/**
 * Nominations on the Storyteller's board: the marks on the seats, the question a tapped mark
 * asks (NominationChooser), what a recorded nomination sets off (NominationAsk), and the vote it
 * opens on players' phones (NominationCount).
 */
import type { CharacterLookup, SeatId } from '#lib/core/model/index.ts';
import {
	characterNominationPrompts,
	nominationMarks,
	type CharacterNominationPrompt
} from '#lib/core/rules/day/nominations.ts';
import {
	nominationPrompts,
	ruleSources,
	type NominationPrompt,
	type RuleFile
} from '#lib/core/rules/rule-sources.ts';
import { partsApart } from '#lib/core/sync/nomination-talk.ts';
import { NominationCount } from '#lib/features/nomination-vote/nomination-count.svelte.ts';
import { nominationsTracked, phoneVotesOn } from '#lib/features/nomination-vote/phone-votes.ts';
import { playerNominations } from '#lib/features/room/player-nominations.svelte.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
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
				const call = this.#call?.call;
				return !!call?.on && call.voiceOn && partsApart(call.moderation.talk);
			}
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
	nominated = (pair: { nominator: SeatId; nominee: SeatId }): void => {
		const { grimoire, day } = this.#context();
		// A nomination put right at night opens no vote.
		if (day && phoneVotesOn(grimoire.game.gameId, this.#call)) this.votes.open(pair);
		this.#setOff(pair);
	};

	#setOff(pair: { nominator: SeatId; nominee: SeatId }): void {
		const { grimoire, characters, gameRules } = this.#context();
		const { game } = grimoire;
		this.asks = [
			...nominationPrompts(game, pair, ruleSources(game, characters, gameRules), characters),
			...characterNominationPrompts(game, pair, characters)
		];
	}

	/**
	 * The seat whose nomination marks were tapped: who did they nominate? A player who may
	 * not nominate (the dead) is asked who nominated them instead.
	 */
	ask(seatId: SeatId): void {
		const made = this.marks(seatId)?.made;
		this.asking = { seatId, side: made === undefined ? 'received' : 'made' };
	}
}
