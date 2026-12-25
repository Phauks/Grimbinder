/**
 * The Helper translating a Library item (M178): each language's asks in turn, what comes back put
 * with the item's words on this device. It carries on when the page is left, so nothing asked for
 * is lost.
 */
import type { HelperStatus } from '#lib/core/helper/helper.ts';
import {
	HELPER_TRANSLATE_API,
	nextTranslateAsk,
	type TranslateResponse,
	withHelperWords
} from '#lib/core/helper/translate.ts';
import {
	DEFAULT_LANGUAGE,
	type ItemLanguages
} from '#lib/core/workshop/languages/item-languages.ts';
import type { ItemText } from '#lib/core/workshop/languages/item-texts.ts';
import { call } from '#lib/features/account/account-api.ts';
import { helperStatus, problemOf } from '#lib/features/helper/helper-talk.svelte.ts';
import { itemLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';

const languagesOf = (itemKey: string): ItemLanguages =>
	itemLanguages.get(itemKey) ?? { original: DEFAULT_LANGUAGE, words: {} };

class HelperWords {
	#status = $state.raw<HelperStatus>();
	#problem = $state('');
	/** The item and language being translated; one at a time. */
	#busy = $state.raw<{ itemKey: string; language: string }>();

	/** Undefined until the server has answered. */
	get status() {
		return this.#status;
	}
	get problem() {
		return this.#problem;
	}
	get busy() {
		return this.#busy;
	}

	async load(): Promise<void> {
		this.#problem = '';
		this.#status = undefined;
		try {
			this.#status = await helperStatus();
		} catch (error) {
			this.#problem = problemOf(error);
		}
	}

	/** Translates every text of the item with nothing written in `language`. */
	async translate(itemKey: string, language: string, texts: readonly ItemText[]): Promise<void> {
		if (this.#busy) return;
		this.#busy = { itemKey, language };
		this.#problem = '';
		let asked: ReadonlySet<string> = new Set();
		try {
			for (;;) {
				const ask = nextTranslateAsk(languagesOf(itemKey), language, texts, asked);
				if (!ask) return;
				asked = new Set([...asked, ...Object.keys(ask.texts)]);
				const { words, ...status } = await call<TranslateResponse>(
					HELPER_TRANSLATE_API,
					'POST',
					ask
				);
				this.#status = status;
				const now = languagesOf(itemKey);
				// The item is now said to be written in another language.
				if (now.original !== ask.from) return;
				itemLanguages.set(itemKey, withHelperWords(now, language, ask, words));
			}
		} catch (error) {
			this.#problem = problemOf(error);
		} finally {
			this.#busy = undefined;
		}
	}
}

export const helperWords = new HelperWords();
