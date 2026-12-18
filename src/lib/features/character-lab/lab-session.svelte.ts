/**
 * The Character Lab on the Characters page (plans M45, M47): one core character, picked on the
 * left, tested against each character it has a jinx with, on the right (Trevor, 2026-11-05:
 * "the whole lock system is weird ... Just allow setting what the core one is on the left
 * side, start empty"). This holds what the page, the lab panel and the phone's bar share.
 */
import type { Character, CharacterId, GameData, Jinx } from '#lib/core/data/index.ts';
import { builderRuleset, DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	labOpponents,
	stepCharacter,
	type LabData,
	type LabOpponent
} from '#lib/core/lab/lab-game.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { labData } from './lab-data.ts';
import { lab } from './lab-store.svelte.ts';
import { loadLabGame } from './load-lab-game.ts';

export class LabSession {
	/** TPI's characters, once loaded. */
	official = $state.raw<GameData>();
	loading = $state(false);
	/** Bumped on each load, so a frame opens the new game even at the same address. */
	loads = $state(0);

	readonly setup = $derived(lab.current);
	/** The game the lab tests in (Trevor, 2026-12-18), Blood on the Clocktower by default. */
	readonly game: string = $derived(this.setup.game ?? DEFAULT_GAME);
	readonly ruleset: Ruleset = $derived(builderRuleset(this.game));
	/** The game's characters and this device's custom ones for it, once loaded. */
	readonly data: LabData | undefined = $derived(
		this.official ? labData(this.official, this.game) : undefined
	);
	/** The core character, which Previous and Next character swap; none until one is picked. */
	readonly core: CharacterId | undefined = $derived(this.setup.core);
	readonly #kept = $derived(this.core ? [this.core] : []);
	/** Every character with a jinx with the core one, in jinx order. */
	readonly opponents: LabOpponent[] = $derived(
		this.data && this.core ? labOpponents(this.data, this.#kept, { kind: 'jinxes' }) : []
	);
	readonly at = $derived(Math.min(this.setup.index, Math.max(0, this.opponents.length - 1)));
	readonly current: LabOpponent | undefined = $derived(this.opponents[this.at]);

	/** The jinx between the core character and the one shown. */
	readonly pairJinxes: Jinx[] = $derived(this.current?.jinxes ?? []);

	byId = (id: CharacterId): Character | undefined => this.data?.byId.get(id);

	/** Tests in another game: its characters, so no core character yet. */
	setGame(game: string): void {
		if (game === this.game) return;
		const setup = builderRuleset(game).setup;
		const playerCount =
			setup.kind === 'table'
				? Math.min(Math.max(this.setup.playerCount, setup.min), setup.max)
				: this.setup.playerCount;
		lab.update({
			playerCount,
			game: game === DEFAULT_GAME ? undefined : game,
			core: undefined,
			index: 0,
			filler: 'all'
		});
	}

	/** Makes `id` the core character, or clears it. */
	setCore(id: CharacterId | undefined): void {
		lab.update({ core: id, index: 0 });
	}

	/** Shows the opponent at `index` without loading its game. */
	show(index: number): void {
		lab.update({ index });
	}

	/**
	 * Saves a fresh game for the opponent at `index` (the one shown by default), shown in the
	 * page's Storyteller frame on every screen (Trevor, 2026-11-06: "only to show it beneath").
	 */
	async load(index = this.at): Promise<void> {
		if (this.loading) return;
		this.loading = true;
		try {
			const data = this.data ?? labData(await loadOfficialData(), this.game);
			const kept = this.core ? [this.core] : [];
			const list = this.core ? labOpponents(data, kept, { kind: 'jinxes' }) : [];
			const i = Math.min(Math.max(0, index), Math.max(0, list.length - 1));
			const game = await loadLabGame(
				data,
				{
					playerCount: this.setup.playerCount,
					locked: kept,
					opponent: list[i]?.id,
					// The opponent always plays (Trevor, 2026-11-04: "jinx partner is is a weird
					// setting").
					place: 'in-play',
					filler: this.setup.filler,
					setupTokens: this.setup.setupTokens,
					ruleset: this.ruleset
				},
				this.setup.gameId,
				this.setup.startDay
			);
			lab.update({ index: i, gameId: game.game.gameId });
			this.loads++;
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		} finally {
			this.loading = false;
		}
	}

	/**
	 * Swaps the core character for the one before or after it in `roles.json` with a jinx, and
	 * loads that game (Trevor, 2026-11-03: "so that you don't have to go into the character
	 * selector each time").
	 */
	async stepCore(step: -1 | 1): Promise<void> {
		if (!this.data || !this.core) return;
		const next = stepCharacter(this.data, this.core, step, [], true);
		if (!next) return;
		this.setCore(next);
		await this.load(0);
	}
}
