import { stoppedIn } from '#lib/core/words/stopped-words.ts';

/**
 * The window that says a word was stopped (Trevor, 2026-12-25: "Stop it before it's sent"),
 * opened from anywhere: by the room's socket before it sends, by a server that turned a post
 * down (account-api.ts), and by the fields that keep what others will see.
 */
class StoppedWords {
	open = $state(false);
	/** As the person wrote it. */
	word = $state('');
	/** What it was in, for "This is a mistake"; empty when only the word is known. */
	wrote = $state('');

	show(word: string, wrote = ''): void {
		this.word = word;
		this.wrote = wrote;
		this.open = true;
	}

	/** Whether others may see `written`; when they may not, the window says which word it is. */
	allow(written: unknown): boolean {
		const word = stoppedIn(written);
		if (word === undefined) return true;
		this.show(word, typeof written === 'string' ? written : '');
		return false;
	}
}

export const stoppedWords = new StoppedWords();
