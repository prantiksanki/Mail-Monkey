/**
 * Fragment shader for the orb: a bright cap over deep colour, with a soft flame
 * rising through it. Field names in `Bloop` match the values set by OrbBloop.
 */
export const BLOOP_WGSL = /* wgsl */ `
struct Bloop {
	time: f32,
	micLevel: f32,
	stateListen: f32,
	listenTimestamp: f32,
	stateThink: f32,
	thinkTimestamp: f32,
	stateSpeak: f32,
	speakTimestamp: f32,
	avgMag: vec4f,
	cumulativeAudio: vec4f,
	viewport: vec2f,
	watercolorStrength: f32,
	watercolorAnimated: f32,
	bloopColorMain: vec4f,
	bloopColorLow: vec4f,
	bloopColorMid: vec4f,
	bloopColorHigh: vec4f,
}

@group(0) @binding(0) var<uniform> ubo: Bloop;

fn hash(p: vec2f) -> f32 {
	return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}

fn noise(p: vec2f) -> f32 {
	let i = floor(p);
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x),
		mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), u.x),
		u.y,
	);
}

// How far into a state we are, easing from 0 to 1.
fn entered(on: f32, since: f32) -> f32 {
	return on * smoothstep(0.0, 0.5, ubo.time - since);
}

@fragment
fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
	// -1..1, with y pointing up.
	var p = position.xy / ubo.viewport * 2.0 - 1.0;
	p.y = -p.y;

	let listen = entered(ubo.stateListen, ubo.listenTimestamp);
	let think = entered(ubo.stateThink, ubo.thinkTimestamp);
	let speak = entered(ubo.stateSpeak, ubo.speakTimestamp);
	let level = clamp(ubo.micLevel * 2.2, 0.0, 1.0);

	// Breathes gently, and swells with the voice.
	let radius = 0.94 + 0.008 * sin(ubo.time * 1.6) + 0.045 * level * (listen + speak);
	let dist = length(p);
	let pixel = 2.0 / min(ubo.viewport.x, ubo.viewport.y);
	let alpha = 1.0 - smoothstep(radius - pixel * 1.5, radius, dist);

	// Voice and "thinking" both make the colour move faster.
	let t = ubo.time * (0.75 + 0.9 * think) + ubo.cumulativeAudio.x * 0.02;
	let uv = p / radius;

	// The flame: a narrow tip at the top that widens downwards and sways.
	let sway = (noise(vec2f(uv.y * 1.1 - t * 0.7, t * 0.35)) - 0.5) * 0.55;
	let centre = -0.18 + (noise(vec2f(t * 0.3, 7.0)) - 0.5) * 0.5 + sway;
	let width = 0.09 + 0.3 * clamp(0.9 - uv.y, 0.0, 2.0);
	let offset = (uv.x - centre) / width;
	let flame = exp(-offset * offset);

	// Brightness runs from 0 (deep blue, below) to 1 (cream, above), with a
	// slowly rolling boundary between them.
	let roll = (noise(vec2f(uv.x * 1.5 + t * 0.55, t * 0.4)) - 0.5) * 0.55;
	let soft = (noise(uv * 1.9 + vec2f(t * 0.25, -t * 0.6)) - 0.5) * 0.3;
	var light = smoothstep(-0.45, 0.85, uv.y + roll + soft * (0.5 + ubo.watercolorStrength) + 0.12 * level);
	light -= flame * 0.6 * smoothstep(-0.7, 0.2, uv.y) * (1.0 - 0.45 * smoothstep(0.55, 1.0, uv.y));

	var color = mix(ubo.bloopColorMain.rgb, ubo.bloopColorMid.rgb, smoothstep(0.02, 0.55, light));
	color = mix(color, ubo.bloopColorHigh.rgb, smoothstep(0.5, 0.95, light));
	color = mix(color, ubo.bloopColorLow.rgb, smoothstep(0.86, 1.0, dist / radius) * (1.0 - smoothstep(0.0, 0.5, light)) * 0.35);

	// Barely-there grain, which also hides banding in the gradient.
	color += (hash(position.xy) - 0.5) * 0.008;

	// Premultiplied alpha.
	return vec4f(color * alpha, alpha);
}
`;
