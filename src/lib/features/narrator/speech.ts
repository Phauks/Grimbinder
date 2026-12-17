/**
 * Reads a line aloud in the device's own voice (the Web Speech API), for the app's narrator
 * (Host: The app, Trevor 2026-12-17). A device with no voice, or one that never says it has
 * finished, still moves on: each line ends after about the time it takes to read.
 */

/** About how long a line takes to say: a third of a second a word, and a breath after. */
export function readingMs(text: string): number {
	return text.split(/\s+/).filter(Boolean).length * 330 + 700;
}

/** Says `text`; resolves when it is said, or when `signal` stops it. */
export function speak(text: string, signal: AbortSignal): Promise<void> {
	return new Promise((done) => {
		if (signal.aborted) return done();
		const voice = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;
		// Never longer than twice the reading time, whatever the voice does.
		const timer = setTimeout(() => finish(), readingMs(text) * (voice ? 2 : 1));
		const finish = () => {
			clearTimeout(timer);
			signal.removeEventListener('abort', stop);
			done();
		};
		const stop = () => {
			voice?.cancel();
			finish();
		};
		signal.addEventListener('abort', stop);
		if (!voice) return;
		const line = new SpeechSynthesisUtterance(text);
		line.onend = finish;
		line.onerror = finish;
		voice.speak(line);
	});
}

/** Holds or lets go of the voice mid-line, with the narrator's Pause. */
export function holdVoice(held: boolean): void {
	if (typeof speechSynthesis === 'undefined') return;
	if (held) speechSynthesis.pause();
	else speechSynthesis.resume();
}

/** Stops any line being read (leaving the narrator). */
export function hushVoice(): void {
	if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}
