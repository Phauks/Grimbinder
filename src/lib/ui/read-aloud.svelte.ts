import { preferences } from '#lib/ui/preferences.svelte.ts';
import { readPhrases, type Phrase } from '#lib/ui/read-phrases.ts';
import { speak } from '#lib/ui/speech.ts';

/**
 * Reads what a card shows aloud in the device's own voice (Trevor, 2026-12-23), for people who
 * find reading hard. One card at a time: starting another stops the first. The words are marked
 * as they are read, where the browser can (the CSS Custom Highlight API).
 */

/** Names of the marks, styled in base.css. */
const PHRASE_MARK = 'read-aloud';
const WORD_MARK = 'read-aloud-word';

const synth = () => (typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis);

function mark(name: string, range?: Range): void {
	if (typeof CSS === 'undefined' || !('highlights' in CSS)) return;
	if (range) CSS.highlights.set(name, new Highlight(range));
	else CSS.highlights.delete(name);
}

/** A voice kept on the device, in the page's language if there is one: nothing said leaves it. */
export function deviceVoice(
	voices: readonly SpeechSynthesisVoice[],
	language: string
): SpeechSynthesisVoice | undefined {
	const own = voices.filter((voice) => voice.localService);
	const speaks = own.filter(
		(voice) => voice.lang.split(/[-_]/)[0]!.toLowerCase() === language.split('-')[0]!.toLowerCase()
	);
	return speaks.find((voice) => voice.default) ?? speaks[0] ?? own.find((v) => v.default) ?? own[0];
}

class ReadAloud {
	/** Who is being read, by the button that started it. */
	reading = $state.raw<symbol>();
	/** The device's voices, which some browsers only list after a moment. */
	#voices = $state.raw<readonly SpeechSynthesisVoice[]>([]);
	#stop?: AbortController;

	/** Whether this browser can read at all. */
	readonly supported = !!synth();
	readonly ownVoice = $derived(
		deviceVoice(
			this.#voices,
			typeof document === 'undefined' ? 'en' : document.documentElement.lang || 'en'
		)
	);

	/** Keeps the list of voices up to date while a button shows; returns what stops that. */
	watchVoices(): (() => void) | undefined {
		const voices = synth();
		if (!voices) return undefined;
		const read = () => (this.#voices = voices.getVoices());
		read();
		// Safari has no addEventListener on it in older versions.
		voices.addEventListener?.('voiceschanged', read);
		return () => voices.removeEventListener?.('voiceschanged', read);
	}

	/** Reads `root` for `who`; `own` keeps it to a voice on the device. */
	async start(who: symbol, root: Element, own: boolean): Promise<void> {
		this.stop();
		const voice = own ? this.ownVoice : undefined;
		if (own && !voice) return;
		const stop = new AbortController();
		this.#stop = stop;
		this.reading = who;
		for (const phrase of readPhrases(root)) {
			if (stop.signal.aborted) return;
			await this.#say(phrase, stop.signal, voice);
		}
		if (!stop.signal.aborted) this.stop();
	}

	#say(phrase: Phrase, signal: AbortSignal, voice?: SpeechSynthesisVoice): Promise<void> {
		const range = phrase.range();
		mark(PHRASE_MARK, range);
		mark(WORD_MARK);
		range.startContainer.parentElement?.scrollIntoView({ block: 'nearest' });
		return speak(phrase.text, signal, {
			voice,
			rate: preferences.current.readingSpeed,
			onWord: (index) => {
				const word = /^\S+/.exec(phrase.text.slice(index))?.[0];
				if (word && !signal.aborted) mark(WORD_MARK, phrase.range(index, index + word.length));
			}
		});
	}

	/** Stops reading; given `who`, only if it is theirs. */
	stop(who?: symbol): void {
		if (who && this.reading !== who) return;
		this.#stop?.abort();
		this.#stop = undefined;
		this.reading = undefined;
		mark(PHRASE_MARK);
		mark(WORD_MARK);
	}
}

export const readAloud = new ReadAloud();
