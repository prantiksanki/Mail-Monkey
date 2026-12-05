"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Minimal typing for the browser's (prefixed) Web Speech API. */
interface SpeechRecognitionResultLike {
	isFinal: boolean;
	0: { transcript: string };
}

interface SpeechRecognitionLike {
	lang: string;
	continuous: boolean;
	interimResults: boolean;
	onresult:
		| ((event: {
				resultIndex: number;
				results: ArrayLike<SpeechRecognitionResultLike>;
		  }) => void)
		| null;
	onerror: (() => void) | null;
	onend: (() => void) | null;
	start: () => void;
	stop: () => void;
	abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
	if (typeof window === "undefined") {
		return null;
	}
	const w = window as unknown as {
		SpeechRecognition?: SpeechRecognitionCtor;
		webkitSpeechRecognition?: SpeechRecognitionCtor;
	};
	return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Live captions while the user speaks, from the browser's own speech
 * recognition (Chrome/Edge). Display only — the recorded audio is still
 * transcribed server-side for the actual command; where the browser has no
 * recognizer this simply stays empty.
 */
export function useLiveTranscript() {
	const [text, setText] = useState("");
	const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
	const finalRef = useRef("");

	const stop = useCallback(() => {
		const rec = recognitionRef.current;
		recognitionRef.current = null;
		if (rec) {
			rec.onend = null;
			try {
				rec.stop();
			} catch {
				// Already stopped.
			}
		}
	}, []);

	const start = useCallback(() => {
		stop();
		finalRef.current = "";
		setText("");
		const Ctor = getRecognitionCtor();
		if (!Ctor) {
			return;
		}
		const rec = new Ctor();
		rec.lang = navigator.language || "en-IN";
		rec.continuous = true;
		rec.interimResults = true;
		rec.onresult = (event) => {
			let interim = "";
			for (let i = event.resultIndex; i < event.results.length; i++) {
				const result = event.results[i];
				if (result.isFinal) {
					finalRef.current += `${result[0].transcript} `;
				} else {
					interim += result[0].transcript;
				}
			}
			setText(`${finalRef.current}${interim}`.trim());
		};
		rec.onerror = () => {
			// Live captions are best-effort; the recording continues.
		};
		// Chrome ends a session after silence; keep listening while recording.
		rec.onend = () => {
			if (recognitionRef.current === rec) {
				try {
					rec.start();
				} catch {
					recognitionRef.current = null;
				}
			}
		};
		recognitionRef.current = rec;
		try {
			rec.start();
		} catch {
			recognitionRef.current = null;
		}
	}, [stop]);

	useEffect(() => stop, [stop]);

	return { text, start, stop, supported: !!getRecognitionCtor() };
}
