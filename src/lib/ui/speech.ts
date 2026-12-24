/**
 * Reads a line aloud in the device's own voice (the Web Speech API), for the app's narrator
 * (Host: The app, Trevor 2026-12-17) and Read aloud (read-aloud.svelte.ts). A device with no voice, or one that never says it has
 * finished, still moves on: each line ends after about the time it takes to read.
 */

/** What reads a night's lines: this, or Bella's recordings (recorded-voice.ts). */
export interface LineVoice {
	/** Says `text`; resolves when it is said, or when `signal` stops it. */
	speak(text: string, signal: AbortSignal): Promise<void>;
	/** Holds or lets go of the voice mid-line, with the narrator's Pause. */
	hold(held: boolean): void;
	/** Stops any line being read (leaving the narrator). */
	hush(): void;
}

/** About how long a line takes to say: a third of a second a word, and a breath after. */
export function readingMs(text: string): number {
	return text.split(/\s+/).filter(Boolean).length * 330 + 700;
}

interface Manner {
	/** The voice to use; the browser's choice for the page's language when left out. */
	voice?: SpeechSynthesisVoice;
	/** How fast: 1 is the voice's own pace. */
	rate?: number;
	/** Each word as it starts, by its place in `text`; many voices never say (MDN, boundary). */
	onWord?: (index: number) => void;
}

/** Says `text`; resolves when it is said, or when `signal` stops it. */
export function speak(text: string, signal: AbortSignal, manner: Manner = {}): Promise<void> {
	const { voice: chosen, rate = 1, onWord } = manner;
	return new Promise((done) => {
		if (signal.aborted) return done();
		const voice = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;
		// Never longer than twice the reading time, whatever the voice does.
		const timer = setTimeout(() => finish(), (readingMs(text) * (voice ? 2 : 1)) / rate);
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
		if (chosen) {
			line.voice = chosen;
			line.lang = chosen.lang;
		}
		line.rate = rate;
		if (onWord) line.onboundary = (event) => event.name !== 'sentence' && onWord(event.charIndex);
		line.onend = finish;
		line.onerror = finish;
		voice.speak(line);
	});
}

function hold(held: boolean): void {
	if (typeof speechSynthesis === 'undefined') return;
	if (held) speechSynthesis.pause();
	else speechSynthesis.resume();
}

function hush(): void {
	if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** The device's own voice. */
export const phoneVoice: LineVoice = {
	speak: (text, signal) => speak(text, signal),
	hold,
	hush
};
