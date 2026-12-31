import { getContext, setContext } from 'svelte';
import type { CharacterLookup, Game, SeatId } from '#lib/core/model/index.ts';
import type { NightStep } from '#lib/core/rules/night/night-order.ts';
import { infoSource } from '#lib/core/sync/info-source.ts';
import { grimoireToSend } from '#lib/core/sync/grimoire-pictures.ts';
import type { NightInfoCard, NightInfoGiven, NightInfoStatus } from '#lib/core/sync/room.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { NIGHT_GRIMOIRE } from '#lib/features/room/host-night-info.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { BusyNight } from './busy-night.svelte.ts';
import { busyLines, busyQuestions } from './busy-questions.ts';
import type { ShownInfoCard } from './shown.ts';

/** Which button sends, to whom, and the players the Storyteller would point at. */
export interface NightSendTarget {
	key: string;
	to: readonly SeatId[];
	points?: readonly SeatId[];
}

/** Sends cards where a button asked for them to go. */
export type SendCards = (cards: readonly ShownInfoCard[]) => void;

interface NightSendStep {
	open: OpenGame;
	step: NightStep | undefined;
	/** Who the step wakes. */
	holders: readonly SeatId[];
	/** The step is tonight's, on the Storyteller's own board. */
	tonight: boolean;
}

/** A card as the room carries it, by ids; its players in seat order, so the order tells nothing. */
export function nightInfoCard(
	card: ShownInfoCard,
	points: readonly SeatId[],
	seating: readonly SeatId[]
): NightInfoCard {
	const seats = seating.filter((s) => points.includes(s));
	return {
		...(card.title ? { title: card.title } : {}),
		...(card.detail ? { detail: card.detail } : {}),
		...(card.nowrap ? { nowrap: true as const } : {}),
		...(card.font ? { font: card.font } : {}),
		...(card.characters?.length
			? {
					characters: card.characters.map(({ character, alignment }) => ({
						id: character.id,
						...(alignment ? { alignment } : {})
					}))
				}
			: {}),
		...(seats.length ? { seats } : {})
	};
}

/**
 * A night step's cards, question and Grimoire on its player's own device, in an online game (plan
 * M161; Trevor, 2026-12-23, "A: Middle of the board"). Every eye (ShowToPlayerButton) gets a
 * Send from here: it opens its card as the eye does, and the step hands the card to `taken`
 * instead of the screen. The step provides it (`provideNightSend`).
 *
 * Round a table it is there with Keep everyone busy on (`busy`): whatever one player is given,
 * everyone else gets a card like it, and none says which character it comes from.
 */
export class NightSend {
	readonly #host = roomHost();
	readonly #call = gameCallOf();
	readonly #step: () => NightSendStep;
	/** Keep everyone busy, for a game round one table. */
	readonly busy: BusyNight;
	#target: NightSendTarget | undefined;
	/**
	 * The next send says which character it comes from, where its player may know (`infoSource`).
	 * Turned off for one send: it is on again after it, and on another step.
	 */
	named = $state(true);

	constructor(step: () => NightSendStep) {
		this.#step = step;
		this.busy = new BusyNight(() => step().open.game.gameId);
	}

	/** An online game's step tonight (as StepTalk), or one round a table with everyone kept busy. */
	readonly on = $derived.by(() => {
		const call = this.#call?.main;
		const { step, tonight } = this.#step();
		return !!step && tonight && !!this.#host.code && (call?.on || call?.chatOn || this.busy.on);
	});

	get game(): Game {
		return this.#step().open.game;
	}
	get characters(): CharacterLookup {
		return this.#step().open.characters;
	}
	get holders(): readonly SeatId[] {
		const { step, holders } = this.#step();
		return step?.storytellerAbility ? [] : holders;
	}
	/** One of the step's players may be told a character: `named` has something to turn off. */
	readonly hasSource = $derived.by(
		() => !this.busy.on && this.holders.some((s) => !!this.#sourceFor(s))
	);

	/** The seat's player has a device in the room. */
	reaches(seatId: SeatId): boolean {
		return this.#host.members.some((m) => m.seatId === seatId);
	}

	/** Runs `show`, an eye's own tap, with its card going to `target`'s players. */
	run(target: NightSendTarget, show: () => void): void {
		this.#target = target;
		try {
			show();
		} finally {
			this.#target = undefined;
		}
	}

	/** Where the card being opened goes instead of this screen; undefined for the eye itself. */
	taken(): SendCards | undefined {
		const target = this.#target;
		return target && ((cards) => this.cards(target, cards));
	}

	cards({ key, to, points = [] }: NightSendTarget, cards: readonly ShownInfoCard[]): void {
		if (cards.length === 0) return;
		const { seating } = this.game;
		this.#give(key, to, (seatId) => {
			// Several players learning each other are each told of the others.
			const about = to.length > 1 ? points.filter((s) => s !== seatId) : points;
			return {
				kind: 'cards',
				cards: cards.map((card) => nightInfoCard(card, card.seats ?? about, seating))
			};
		});
	}

	ask(key: string, seatId: SeatId, count: number, orNoOne = false): void {
		this.#give(key, [seatId], () => ({ kind: 'ask', count, ...(orNoOne ? { orNoOne } : {}) }));
	}

	grimoire(key: string): void {
		const { grimoire: shared, table } = this.#host;
		const grimoire = grimoireToSend(shared.shared(this.#step().open, NIGHT_GRIMOIRE), table.places);
		this.#give(key, this.holders, () => ({ kind: 'grimoire' }), grimoire);
	}

	/** What the button `key` sent, while it stands. */
	sent(key: string): readonly NightInfoStatus[] {
		return this.#host.nightInfo.of(this.#keyOf(key));
	}

	takeBack(key: string): void {
		this.#host.nightInfo.takeBack(this.#keyOf(key));
	}

	#keyOf(key: string): string {
		return `${this.game.gameId}:${this.#step().step?.id ?? ''}:${key}`;
	}

	#sourceFor(seatId: SeatId) {
		const { step } = this.#step();
		return step && infoSource(this.game, step, seatId, this.characters);
	}

	#give(
		key: string,
		to: readonly SeatId[],
		info: (seatId: SeatId) => NightInfoGiven,
		grimoire?: Parameters<ReturnType<typeof roomHost>['nightInfo']['give']>[3]
	): void {
		const busy = this.busy.on;
		let last: NightInfoGiven | undefined;
		for (const seatId of to) {
			if (!this.reaches(seatId)) continue;
			const from = this.named && !busy ? this.#sourceFor(seatId) : undefined;
			const given = { ...info(seatId), ...(from ? { from } : {}) };
			const sent = busy ? alike(given) : given;
			if (this.#host.nightInfo.give(this.#keyOf(key), seatId, sent, grimoire)) last = sent;
		}
		if (busy && last) this.#host.nightInfo.keepBusy(fillers(last, this.busy.devices.length));
		this.named = true;
	}
}

/** `given` as everyone's card looks while the table is kept busy: a question asks in words. */
function alike(given: NightInfoGiven): NightInfoGiven {
	if (given.kind === 'grimoire') return given;
	if (given.kind === 'cards') {
		const cards = given.cards.map((card) => ({ title: t('busy.yours'), ...card }));
		return { ...given, cards, busy: true };
	}
	return { ...given, title: t('busy.which', { count: given.count }), busy: true };
}

const fillers = (given: NightInfoGiven, devices: number): NightInfoGiven[] =>
	given.kind === 'ask' ? busyQuestions(devices, given.count, !!given.orNoOne) : busyLines(devices);

const KEY = Symbol('night-send');

export function provideNightSend(step: () => NightSendStep): NightSend {
	return setContext(KEY, new NightSend(step));
}

/** The night step's sender; undefined where no step provides one (the strip, setup). */
export function useNightSend(): NightSend | undefined {
	return getContext<NightSend | undefined>(KEY);
}
