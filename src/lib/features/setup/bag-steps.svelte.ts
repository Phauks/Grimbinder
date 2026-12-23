import { MediaQuery } from 'svelte/reactivity';
import type { GameId } from '#lib/core/model/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { scrollToTop } from '#lib/ui/layout/column-scroll.ts';
import type { BluffSets } from './bluff-sets.svelte.ts';

/**
 * The game last left on its Players step: a special rule turned on there opens the screen again,
 * which stays where it was, although the rule may have chosen a character by then (+1).
 */
let leftOnPlayers: GameId | undefined;

export type BagStep = 'players' | 'characters' | 'bluffs';

export interface BagStepsContext {
	gameId: GameId | undefined;
	/** The game and its selection are open. */
	ready: boolean;
	players: number;
	/** The characters chosen, and how many they should add up to (Travellers join beside them). */
	chosen: number;
	tokens: number;
	/** The bluff sets, in a game that has any. */
	bluffs: BluffSets | undefined;
	/** The bag in the game holds this selection already: the main button goes back to its draw. */
	sameBag: boolean;
	/** The Characters step has something to settle first: Build bag waits, disabled, beside it. */
	blocked: boolean;
	/** The game mode deals no bag, so there are no steps to it. */
	noBag: boolean;
}

/**
 * The steps of building the bag (Trevor, 2026-12-22: "Steps"): Characters, then Bluffs, and on a
 * phone or tablet Players first, which a computer window has beside them. The main button names
 * the next one until the bag can be built; the steps are tabs, so any can be opened at any time.
 */
export class BagSteps {
	#context: () => BagStepsContext;
	/** Below this the players' column isn't beside the characters (Page's `side`). */
	#wide = new MediaQuery('min-width: 75rem', true);
	/** A small phone (360 wide): the steps go by name alone, so all three fit on the row. */
	#small = new MediaQuery('max-width: 23.5rem', false);
	#chosen = $state<BagStep>();

	constructor(context: () => BagStepsContext) {
		this.#context = context;
		// Coming back to a bag being chosen opens on its characters, a new one on the players.
		$effect(() => {
			const { ready, chosen, gameId } = this.#context();
			if (!ready || this.#chosen !== undefined) return;
			this.#chosen = chosen > 0 && leftOnPlayers !== gameId ? 'characters' : 'players';
			if (this.#chosen === 'players') leftOnPlayers = gameId;
		});
	}

	get narrow(): boolean {
		return !this.#wide.current;
	}

	readonly all: { value: BagStep; label: string }[] = $derived.by(() => {
		const { players, chosen, tokens, bluffs, noBag } = this.#context();
		if (noBag) return [];
		const small = this.#small.current;
		return [
			...(this.narrow
				? [
						{
							value: 'players' as const,
							label: small
								? t('setup.step.players')
								: t('setup.step.playersCount', { count: players })
						}
					]
				: []),
			{
				value: 'characters' as const,
				label: small
					? t('setup.step.characters')
					: t('setup.step.charactersCount', { count: chosen, total: tokens })
			},
			...(bluffs
				? [
						{
							value: 'bluffs' as const,
							// Nobody is shown any bluffs: no count to fill.
							label:
								bluffs.places && !small
									? t('setup.step.bluffsCount', { count: bluffs.chosen, total: bluffs.places })
									: t('setup.step.bluffs')
						}
					]
				: [])
		];
	});

	/** One step alone needs no tabs (a computer window in a game with no bluffs). */
	get shown(): boolean {
		return this.all.length > 1;
	}

	get current(): BagStep {
		const step = this.#chosen ?? 'players';
		return this.all.some((s) => s.value === step) ? step : 'characters';
	}

	open(step: BagStep): void {
		this.#chosen = step;
		leftOnPlayers = step === 'players' ? this.#context().gameId : undefined;
		scrollToTop(document.querySelector('main [data-main]'));
	}

	/** Whether a part of the screen shows now: with no steps to it, the players and characters do. */
	shows(part: BagStep): boolean {
		if (this.#context().noBag) return part !== 'bluffs';
		return this.current === part || (part === 'players' && !this.narrow);
	}

	/** The step the main button opens; none when it builds the bag, or goes back to its draw. */
	readonly next: { label: string; open: () => void } | undefined = $derived.by(() => {
		const { bluffs, sameBag, blocked, noBag } = this.#context();
		if (sameBag || noBag) return undefined;
		if (this.current === 'players')
			return { label: t('setup.characters'), open: () => this.open('characters') };
		if (this.current === 'characters' && !blocked && bluffs && bluffs.chosen < bluffs.places)
			return { label: t('setup.step.bluffs'), open: () => this.open('bluffs') };
		return undefined;
	});

	/** The step Back opens (Trevor, 2026-12-23: "One step back, everywhere"); none on the first. */
	readonly previous: { label: string; open: () => void } | undefined = $derived.by(() => {
		const before = this.all[this.all.findIndex((s) => s.value === this.current) - 1]?.value;
		if (!before) return undefined;
		const label = before === 'players' ? t('setup.step.players') : t('setup.characters');
		return { label, open: () => this.open(before) };
	});
}
