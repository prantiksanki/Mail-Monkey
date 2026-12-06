"use client";

import { type RefObject, useEffect, useRef } from "react";

import type { OrbAudioMode } from "./types";

export interface OrbAudioAnalyzer {
	update: () => void;
	allAvg: number;
	lowAvg: number;
	midAvg: number;
	highAvg: number;
}

/**
 * Live loudness of the microphone (0–255 per band) while `audioMode` is "mic".
 * The ref is null otherwise, and the microphone is released.
 */
export function useOrbAudio(
	audioMode: OrbAudioMode,
	_audioElement?: RefObject<HTMLAudioElement | null>,
	_audioSrc?: string,
) {
	const analyzerRef = useRef<OrbAudioAnalyzer | null>(null);

	useEffect(() => {
		if (audioMode !== "mic" || !navigator.mediaDevices?.getUserMedia) {
			return;
		}
		let cancelled = false;
		let stream: MediaStream | undefined;
		let context: AudioContext | undefined;

		async function listen() {
			stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			if (cancelled) {
				for (const track of stream.getTracks()) {
					track.stop();
				}
				return;
			}
			context = new AudioContext();
			const analyser = context.createAnalyser();
			analyser.fftSize = 256;
			context.createMediaStreamSource(stream).connect(analyser);
			const bins = new Uint8Array(analyser.frequencyBinCount);
			const average = (from: number, to: number) => {
				let sum = 0;
				for (let i = from; i < to; i++) {
					sum += bins[i] ?? 0;
				}
				return sum / (to - from);
			};

			analyzerRef.current = {
				allAvg: 0,
				lowAvg: 0,
				midAvg: 0,
				highAvg: 0,
				update() {
					analyser.getByteFrequencyData(bins);
					this.allAvg = average(0, 96);
					this.lowAvg = average(0, 12);
					this.midAvg = average(12, 48);
					this.highAvg = average(48, 96);
				},
			};
		}

		// Denied permission just leaves the orb calm; the recorder reports it.
		listen().catch(() => {});

		return () => {
			cancelled = true;
			analyzerRef.current = null;
			for (const track of stream?.getTracks() ?? []) {
				track.stop();
			}
			void context?.close();
		};
	}, [audioMode]);

	return analyzerRef;
}
