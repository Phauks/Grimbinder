import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { showCharacters, showGaps } from '#lib/features/room/show-characters.ts';
import { dealCheck } from '#lib/features/setup/deal-check.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { SeatPick } from './board.ts';
import type { PhaseFlow } from './phase-flow.svelte.ts';
import type { BankRun } from './reminders/bank-run.ts';

export interface SeatAsksContext {
	game: Game;
	characters: CharacterLookup;
	flow: PhaseFlow;
	/** Watching, looking back through History, or the game is over: the board asks nothing. */
	readOnly: boolean;
}

/**
 * What the board asks the Storyteller to tap seats for, over the bank's strip (`BankAsk`): the
 * day's Execution, or the check of the deal before anyone sees theirs (Trevor, 2026-12-22).
 */
export class SeatAsks {
	#context: () => SeatAsksContext;

	constructor(context: () => SeatAsksContext) {
		this.#context = context;
	}

	/** The deal is being checked (`dealCheck`). */
	readonly checkingDeal: boolean = $derived.by(() => {
		const { game, flow, readOnly } = this.#context();
		return !readOnly && !flow.picking && dealCheck.on(game);
	});

	/** What a tap on a seat does while the board asks for one. */
	readonly pick: SeatPick | undefined = $derived.by(() => {
		const { game, flow } = this.#context();
		if (flow.picking)
			return {
				picked: flow.pickedSeat ? [flow.pickedSeat] : [],
				// Today's nominees glow while the executed player is tapped.
				glow: game.today.entries.flatMap((e) => (e.kind === 'nomination' ? [e.nominee] : [])),
				onPick: (seatId) => flow.pick(seatId)
			};
		if (this.checkingDeal)
			return { picked: dealCheck.picked, onPick: (seatId) => dealCheck.pick(game, seatId) };
		return undefined;
	});

	/** The bank's button: Show characters while the deal is checked, else the phase's own. */
	readonly run: BankRun = $derived.by(() => {
		const { game, characters, flow } = this.#context();
		if (!this.checkingDeal) return flow.run;
		return {
			label: t('room.roles.show'),
			text: t('room.roles.show'),
			icon: 'show',
			disabled: false,
			onclick: () => {
				// Some would see theirs on this device, or not at all: DealCheckBar says who first.
				if (showGaps(game, characters).length) {
					dealCheck.asking = true;
					return;
				}
				dealCheck.stop();
				showCharacters(game, characters);
			}
		};
	});
}
