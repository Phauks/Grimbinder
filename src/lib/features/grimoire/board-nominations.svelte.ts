/**
 * Nominations on the Storyteller's board: the marks on the seats, the question a tapped mark
 * asks (NominationChooser), what a recorded nomination sets off (NominationAsk), and the vote it
 * opens on players' phones (NominationCount).
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterLookup, SeatId } from '#lib/core/model/index.ts';
import {
	characterNominationPrompts,
	nominationMarks,
	storytellerNominates,
	type CharacterNominationPrompt,
	type NominationPair
} from '#lib/core/rules/day/nominations.ts';
import {
	nominationPrompts,
	ruleSources,
	type NominationPrompt,
	type RuleFile
} from '#lib/core/rules/rule-sources.ts';
import { partsApart } from '#lib/core/sync/nomination-talk.ts';
import { NominationCount } from '#lib/features/nomination-vote/nomination-count.svelte.ts';
import { SlowCount } from '#lib/features/nomination-vote/slow-count.svelte.ts';
import { nominationsTracked, phoneVotesOn } from '#lib/features/nomination-vote/phone-votes.ts';
import { playerNominations } from '#lib/features/room/player-nominations.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Grimoire } from './grimoire.svelte.ts';

interface Context {
	grimoire: Grimoire;
	characters: CharacterLookup;
	gameRules: readonly RuleFile[];
	/** It is the day: nobody nominates in Setup or at night (Trevor, 2026-12-23). */
	day: boolean;
}

export class BoardNominations {
	readonly #context: () => Context;
	readonly #call = gameCallOf();
	/** The open vote on players' phones. */
	readonly votes: NominationCount;
	/** A slow game's votes, open all day (plan M198). */
	readonly slow: SlowCount;
	/** What a recorded nomination sets off under the game's rules (The Warrens, The Djinn's Bargain). */
	asks = $state<(NominationPrompt | CharacterNominationPrompt)[]>([]);
	/** The seat whose marks were tapped, and the side being chosen. */
	asking = $state<{ seatId: SeatId; side: 'made' | 'received' }>();

	/** From the board's setup. */
	constructor(context: () => Context) {
		this.#context = context;
		this.votes = new NominationCount(
			context,
			(pair) => this.#setOff(pair),
			() => {
				const call = this.#call?.main;
				return !!call?.on && call.voiceOn && partsApart(call.moderation.talk);
			}
		);
		this.slow = new SlowCount(
			() => context().grimoire,
			(pair) => this.#setOff(pair, this.asks)
		);
		// Players nominate for themselves only while this board is here to record it.
		$effect(() => {
			const { gameId } = this.#context().grimoire.game;
			if (!phoneVotesOn(gameId, this.#call)) return;
			playerNominations.gameId = gameId;
			return () => {
				playerNominations.gameId = undefined;
			};
		});
	}

	/**
	 * Opens today's nominations for the players, while they nominate for themselves and it hasn't
	 * been done: the board's next step then (Trevor's pick, 2026-12-24: "The next step button").
	 */
	readonly #toOpen = $derived.by((): (() => void) | undefined => {
		const { grimoire, characters } = this.#context();
		const { game } = grimoire;
		const { gameId } = game;
		const phase = roomHost().phase.forPlayers(gameId);
		if (
			playerNominations.gameId !== gameId ||
			!phase ||
			phase.kind === 'setup' ||
			rulesetOf(game.script).nominations.by !== 'players' ||
			playerNominations.stage(game, phase) !== 'closed' ||
			storytellerNominates(game, characters).length
		)
			return undefined;
		return () => playerNominations.open(gameId, phase.number);
	});

	/** What the bank's button does before the day's Execution, if anything. */
	readonly step = $derived.by((): { label: string; onclick: () => void } | undefined => {
		if (this.#toOpen) return { label: t('nomination-vote.open'), onclick: this.#toOpen };
		const { toClose } = this.slow;
		return toClose && { label: t('nomination-vote.slow.close'), onclick: toClose };
	});

	/** Whether this game's nominations are tracked, so the seats keep room for the marks day and night. */
	readonly tracked = $derived.by(() =>
		nominationsTracked(this.#context().grimoire.game.gameId, this.#call)
	);

	/** Today's nomination marks on the seats, by day, while nominations are tracked. */
	readonly marks = $derived.by(() => {
		const { grimoire, characters, day } = this.#context();
		return day && this.tracked ? nominationMarks(grimoire.game, characters) : () => undefined;
	});

	/** What a recorded nomination sets off: the game's special rules, then characters' abilities. */
	nominated = (pair: NominationPair): void => {
		const { grimoire, day } = this.#context();
		// A nomination put right at night opens no vote.
		if (day && phoneVotesOn(grimoire.game.gameId, this.#call)) this.votes.start(pair);
		this.#setOff(pair);
	};

	/** Players' nominations heard together, as in a slow game, ask one after another. */
	#setOff(pair: NominationPair, before: typeof this.asks = []): void {
		const { grimoire, characters, gameRules } = this.#context();
		const { game } = grimoire;
		this.asks = [
			...before,
			...nominationPrompts(game, pair, ruleSources(game, characters, gameRules), characters),
			...characterNominationPrompts(game, pair, characters)
		];
	}

	/**
	 * The seat whose nomination marks were tapped: who did they nominate? A player who may
	 * not nominate (the dead, anyone under the Bishop) is asked who nominated them instead.
	 */
	ask(seatId: SeatId): void {
		const made = this.marks(seatId)?.made;
		this.asking = { seatId, side: made === undefined ? 'received' : 'made' };
	}
}
