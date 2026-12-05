// Voice relay: live speech-to-text for the mobile app.
//
//   phone ──wss /voice-stream?ticket=…──▶ relay ──wss──▶ Sarvam realtime STT
//
// The Sarvam key never leaves the server. A ticket (from POST
// /api/ai/voice-stream/ticket) proves who the user is, how much audio they
// may stream, and works once. Runs as its own container from the web image
// (see aws/server-deploy.sh); Caddy routes /voice-stream to it.
//
// Phone → relay:  {"event":"audio","audio":"<base64 PCM16 16 kHz mono>"} | {"event":"end"}
// Relay → phone:  ready | partial{idx,text} | final{idx,text} | speech_start |
//                 speech_end | limit | error{message,fatal} | done
import http from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { signVoiceUsage, verifyVoiceTicket } from "./ticket.mjs";

const PORT = Number(process.env.VOICE_RELAY_PORT ?? 3001);
const APP_URL = process.env.VOICE_RELAY_APP_URL ?? "http://app:3000";
const SARVAM_URL = "wss://api.sarvam.ai/speech-to-text-realtime/ws";
const BYTES_PER_SECOND = 16000 * 2; // 16 kHz, 16-bit, mono
// One frame from the phone: ≤ 500 ms of audio (Sarvam's "fast" cap).
const MAX_FRAME_B64 = Math.ceil((16000 * 4) / 3) + 16;
const MAX_QUEUED_FRAMES = 100; // audio sent before Sarvam is ready

const secret = process.env.BETTER_AUTH_SECRET;
const sarvamKey = process.env.SARVAM_API_KEY;
if (!secret || !sarvamKey) {
	console.error(
		"[voice-relay] BETTER_AUTH_SECRET and SARVAM_API_KEY are required",
	);
	process.exit(1);
}

const usedNonces = new Map(); // nonce → expiry
const activeUsers = new Set();

function log(message, extra = {}) {
	console.log(
		JSON.stringify({
			at: new Date().toISOString(),
			msg: `[voice-relay] ${message}`,
			...extra,
		}),
	);
}

function sarvamUrl() {
	const params = new URLSearchParams({
		language_code: process.env.VOICE_STT_LANGUAGE ?? "auto",
		model: process.env.VOICE_STT_MODEL ?? "saaras:v4",
		stream_type: "fast",
		mode: "transcribe",
		endpointing: "vad",
		encoding: "linear16",
		sample_rate: "16000",
	});
	return `${SARVAM_URL}?${params}`;
}

async function reportUsage(ticket, seconds) {
	const rounded = Math.round(seconds * 10) / 10;
	try {
		const res = await fetch(`${APP_URL}/api/ai/voice-stream/usage`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				ticket,
				seconds: rounded,
				signature: signVoiceUsage(ticket, rounded, secret),
			}),
			signal: AbortSignal.timeout(10_000),
		});
		if (!res.ok) {
			log("usage report rejected", { status: res.status });
		}
	} catch (error) {
		log("usage report failed", { error: String(error) });
	}
}

function send(ws, message) {
	if (ws.readyState === WebSocket.OPEN) {
		ws.send(JSON.stringify(message));
	}
}

/** Bridges one phone connection to one Sarvam session. */
function relay(client, ticket, rawTicket) {
	activeUsers.add(ticket.u);
	const started = Date.now();
	let bytesSent = 0;
	let billedSeconds = null;
	let began = false; // Sarvam only bills sessions it started
	let reported = false;
	let ending = false;
	const queue = [];

	const upstream = new WebSocket(sarvamUrl(), {
		headers: { "api-subscription-key": sarvamKey },
		handshakeTimeout: 10_000,
	});

	const hardStop = setTimeout(
		() => finish("time limit"),
		(ticket.max + 15) * 1000,
	);

	function endUpstream() {
		if (ending) {
			return;
		}
		ending = true;
		if (upstream.readyState === WebSocket.OPEN) {
			upstream.send(JSON.stringify({ event: "end" }));
			// Sarvam finalizes and closes; don't wait forever.
			setTimeout(() => finish("end timeout"), 8000);
		} else {
			finish("ended before ready");
		}
	}

	function finish(reason) {
		clearTimeout(hardStop);
		activeUsers.delete(ticket.u);
		if (!reported) {
			reported = true;
			const seconds =
				billedSeconds ?? (began ? bytesSent / BYTES_PER_SECOND : 0);
			if (seconds > 0) {
				void reportUsage(rawTicket, seconds);
			}
			log("session closed", {
				reason,
				seconds: Math.round(seconds * 10) / 10,
				ms: Date.now() - started,
			});
		}
		send(client, { event: "done" });
		if (client.readyState === WebSocket.OPEN) {
			client.close(1000);
		}
		if (
			upstream.readyState === WebSocket.OPEN ||
			upstream.readyState === WebSocket.CONNECTING
		) {
			upstream.terminate();
		}
	}

	function forwardAudio(b64) {
		const bytes = Math.floor((b64.length * 3) / 4);
		if (bytesSent + bytes > ticket.max * BYTES_PER_SECOND) {
			send(client, { event: "limit" });
			endUpstream();
			return;
		}
		bytesSent += bytes;
		upstream.send(JSON.stringify({ event: "audio_input", audio: b64 }));
	}

	upstream.on("open", () => {
		for (const b64 of queue.splice(0)) {
			forwardAudio(b64);
		}
	});

	upstream.on("message", (data) => {
		let m;
		try {
			m = JSON.parse(data.toString());
		} catch {
			return;
		}
		switch (m?.event) {
			case "session.begin":
				began = true;
				send(client, { event: "ready" });
				break;
			case "transcript.partial":
				send(client, {
					event: "partial",
					idx: m.utterance_idx,
					text: String(m.text ?? ""),
				});
				break;
			case "transcript.final":
				send(client, {
					event: "final",
					idx: m.utterance_idx,
					text: String(m.text ?? ""),
				});
				break;
			case "vad.speech_start":
				send(client, { event: "speech_start" });
				break;
			case "vad.speech_end":
				send(client, { event: "speech_end" });
				break;
			case "session.end":
				if (typeof m.audio_duration_s === "number") {
					billedSeconds = m.audio_duration_s;
				}
				break;
			case "error":
				log("sarvam error", { code: m.code, fatal: m.is_fatal });
				send(client, {
					event: "error",
					fatal: !!m.is_fatal,
					message: m.is_fatal
						? "Live transcription stopped. Please try again."
						: "",
				});
				if (m.is_fatal) {
					finish(`sarvam ${m.code}`);
				}
				break;
			default:
				break;
		}
	});

	upstream.on("unexpected-response", (_req, res) => {
		log("sarvam refused connection", { status: res.statusCode });
		send(client, {
			event: "error",
			fatal: true,
			message: "Live transcription is unavailable right now.",
		});
		finish(`sarvam http ${res.statusCode}`);
	});
	upstream.on("error", (error) => {
		log("sarvam socket error", { error: String(error) });
		send(client, {
			event: "error",
			fatal: true,
			message: "Live transcription is unavailable right now.",
		});
		finish("sarvam socket error");
	});
	upstream.on("close", () => finish("sarvam closed"));

	client.on("message", (data, isBinary) => {
		if (isBinary || ending) {
			return;
		}
		let m;
		try {
			m = JSON.parse(data.toString());
		} catch {
			return;
		}
		if (
			m?.event === "audio" &&
			typeof m.audio === "string" &&
			m.audio.length <= MAX_FRAME_B64
		) {
			if (upstream.readyState === WebSocket.OPEN) {
				forwardAudio(m.audio);
			} else if (queue.length < MAX_QUEUED_FRAMES) {
				queue.push(m.audio);
			}
		} else if (m?.event === "end") {
			endUpstream();
		}
	});
	client.on("close", () => finish("phone closed"));
	client.on("error", () => finish("phone error"));
}

const server = http.createServer((req, res) => {
	if (req.url === "/voice-stream/health") {
		res.writeHead(200, { "content-type": "text/plain" });
		res.end("ok");
		return;
	}
	res.writeHead(404);
	res.end();
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

server.on("upgrade", (req, socket, head) => {
	const reject = (status, text) => {
		socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`);
		socket.destroy();
	};
	let url;
	try {
		url = new URL(req.url ?? "", "http://relay");
	} catch {
		return reject(400, "Bad Request");
	}
	if (url.pathname !== "/voice-stream") {
		return reject(404, "Not Found");
	}
	const raw = url.searchParams.get("ticket") ?? "";
	const ticket = verifyVoiceTicket(raw, secret);
	if (!ticket || ticket.max <= 0 || usedNonces.has(ticket.n)) {
		return reject(401, "Unauthorized");
	}
	if (activeUsers.has(ticket.u)) {
		return reject(409, "Conflict");
	}
	usedNonces.set(ticket.n, ticket.exp);
	wss.handleUpgrade(req, socket, head, (ws) => relay(ws, ticket, raw));
});

// Forget used nonces once their tickets have expired anyway.
setInterval(() => {
	const now = Date.now();
	for (const [nonce, exp] of usedNonces) {
		if (exp < now) {
			usedNonces.delete(nonce);
		}
	}
}, 60_000).unref();

server.listen(PORT, () => log("listening", { port: PORT }));
