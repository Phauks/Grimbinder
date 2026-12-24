import { isBehindOverlay, watchOverlays } from '#lib/ui/overlay-open.svelte.ts';

/**
 * Shows a camera's `stream` in a `<video>`, held at its last picture while a dialog or sheet
 * covers it (ui/overlay-open.svelte.ts says why). Only the picture: voices play from CallAudio,
 * and a face inside the dialog goes on.
 */
export function showPicture(stream: MediaStream) {
	return (video: HTMLVideoElement) => {
		video.srcObject = stream;
		let held = false;
		$effect(watchOverlays);
		$effect(() => {
			if (isBehindOverlay(video)) {
				held = true;
				video.pause();
			} else if (held) {
				held = false;
				// Covered again before it started: that holds it.
				video.play().catch(() => {});
			}
		});
		return () => {
			video.srcObject = null;
		};
	};
}
