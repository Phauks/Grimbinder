import type { NightInfoGiven } from '#lib/core/sync/room.ts';
import { shuffled } from '#lib/core/rules/night/info-token-characters.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** How many `busy.question` and `busy.line` messages there are (busy-questions.test.ts). */
export const QUESTIONS = 100;
export const LINES = 30;

/** Numbers 1 to `most` in a random order, none again until all have come up. */
class Deck {
	readonly #most: number;
	#left: number[] = [];

	constructor(most: number) {
		this.#most = most;
	}

	draw(count: number): number[] {
		return Array.from({ length: count }, () => {
			if (this.#left.length === 0)
				this.#left = shuffled(Array.from({ length: this.#most }, (_, i) => i + 1));
			return this.#left.pop()!;
		});
	}
}

const questions = new Deck(QUESTIONS);
const lines = new Deck(LINES);

/**
 * How many different cards go round: enough that neighbours differ, few enough that several
 * players answer each question, so its votes are worth showing.
 */
const kinds = (devices: number) => Math.max(2, Math.ceil(devices / 5));

/** What everyone else is asked while one player is asked for `count` players. */
export function busyQuestions(devices: number, count: number, orNoOne: boolean): NightInfoGiven[] {
	return questions.draw(kinds(devices)).map((n) => ({
		kind: 'ask',
		count,
		...(orNoOne ? { orNoOne } : {}),
		title: t(`busy.question.q${n}` as PlainMessageKey),
		busy: true
	}));
}

/** What everyone else closes while one player reads a card, when there are no votes to show. */
export function busyLines(devices: number): NightInfoGiven[] {
	return lines.draw(kinds(devices)).map((n) => ({
		kind: 'cards',
		cards: [{ title: t('busy.nothing'), detail: t(`busy.line.l${n}` as PlainMessageKey) }],
		busy: true
	}));
}

/** What the other `devices` get while one player has `given`: a card of the same shape. */
export const busyFillers = (given: NightInfoGiven, devices: number): NightInfoGiven[] =>
	given.kind === 'ask' ? busyQuestions(devices, given.count, !!given.orNoOne) : busyLines(devices);
