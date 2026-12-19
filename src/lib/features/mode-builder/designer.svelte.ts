import {
	fileKind,
	parseModeOrRule,
	setAt,
	splitIssue,
	type GameFile,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import { modeDraft } from './draft.svelte.ts';
import type { GuideAt } from './guide-at.ts';

/** A game the app plays, which a file may be written for. */
export interface BaseGame {
	id: string;
	name: string;
	version: number;
	parts: Record<string, unknown>;
}

export const BASE_GAMES: readonly BaseGame[] = ALL_RULESETS.map((r) => ({
	id: r.id,
	name: r.name,
	version: r.version,
	parts: r
}));

/** The Game drop-down's option for a game of one's own. */
export const NEW_GAME = 'new-game';

const objectOf = (v: unknown): Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * What every piece of the Game designer reads and changes: the file on the designer, what the
 * checker makes of it, and the game it is for. The page makes one and hands it to each piece
 * (`designer-pieces.ts`), so a piece added or taken away needs nothing else from the page.
 */
export class Designer {
	/** The official characters' ids, once loaded, for the checker. */
	known = $state.raw<ReadonlySet<CharacterId>>();
	/** Save's own problems, listed before the checker's. */
	saveIssues = $state<string[]>([]);

	readonly draft = $derived(modeDraft.current);
	readonly file = $derived(this.draft.file);
	readonly kind = $derived(fileKind(this.file));
	readonly parsed = $derived(parseModeOrRule(this.file, this.known));
	readonly built = $derived<GameMode | SpecialRule | GameFile | undefined>(
		this.parsed.ok
			? 'mode' in this.parsed
				? this.parsed.mode
				: 'rule' in this.parsed
					? this.parsed.rule
					: this.parsed.game
			: undefined
	);
	readonly issues = $derived(this.parsed.ok ? [] : this.parsed.issues);
	readonly shownIssues = $derived([
		...this.saveIssues,
		...this.issues.filter((i) => !this.saveIssues.includes(i))
	]);
	readonly name = $derived(
		typeof this.file.name === 'string' && this.file.name ? this.file.name : ''
	);

	/** The first game the file names, by id. */
	readonly firstGame = $derived.by(() => {
		const games = this.file.games;
		return Array.isArray(games) ? objectOf(games[0]).id : undefined;
	});
	/** The game the file changes; none for a game of one's own. */
	readonly baseGame = $derived(
		this.kind === 'game' ? undefined : BASE_GAMES.find((g) => g.id === this.firstGame)
	);
	/** The Game drop-down's value. */
	readonly gameChoice = $derived(this.kind === 'game' ? NEW_GAME : this.baseGame?.id);
	/** The game parts the file sets itself. */
	readonly gameParts = $derived(objectOf(this.file.game));
	/** The setup parts the file sets. */
	readonly setupParts = $derived(objectOf(this.file.setup));

	constructor(readonly guide: (at: GuideAt) => void) {}

	set(path: readonly (string | number)[], value: unknown) {
		modeDraft.setFile(setAt(this.file, path, value) as Record<string, unknown>);
	}

	/** Writes the file for a game the app plays, or as a game of its own. */
	chooseGame(id: string) {
		let next: Record<string, unknown> = { ...this.file };
		if (id === NEW_GAME) {
			delete next.games;
			next = { ...next, game: next.game ?? {}, version: next.version ?? 1 };
		} else {
			const game = BASE_GAMES.find((g) => g.id === id);
			if (!game) return;
			delete next.version;
			next.games = [{ id: game.id, version: game.version }];
		}
		modeDraft.setFile(next);
	}

	/** One part of the game set, or left to the game (an empty `game` is left out of a mode). */
	setGamePart(part: string, value: unknown) {
		const next = setAt(this.file, ['game', part], value) as Record<string, unknown>;
		const game = next.game as Record<string, unknown> | undefined;
		if (this.kind !== 'game' && game && Object.keys(game).length === 0) delete next.game;
		modeDraft.setFile(next);
	}

	/** How many problems are in a part, `setup.<part>` or `game.<part>`. */
	problemsIn(part: string, root: 'setup' | 'game' = 'setup'): number {
		const at = `${root}.${part}`;
		return this.shownIssues.filter((i) => {
			const { path } = splitIssue(i);
			return path === at || path.startsWith(`${at}.`) || path.startsWith(`${at}[`);
		}).length;
	}
}
