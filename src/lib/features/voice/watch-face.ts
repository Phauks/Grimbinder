import type { VoiceCall } from './voice-call.svelte.ts';

/** A face scrolled out of sight gets no camera (Trevor, 2026-12-18: saving data). */
export function watchFace(call: VoiceCall, speaker: string) {
	return (node: HTMLElement) => {
		const observer = new IntersectionObserver(([entry]) =>
			call.unseen.seen(speaker, entry.isIntersecting)
		);
		observer.observe(node);
		return () => {
			observer.disconnect();
			call.unseen.seen(speaker, true);
		};
	};
}
