/**
 * A game's `alignments` part as the Game designer shows it, in two halves: its sides (their names,
 * colours and what they learn) and how each one wins (Trevor, 2026-12-24: "better delineate what
 * parts it affects (win conditions)"). The file keeps one part, so a mode that changes one half
 * holds both; these say which half differs from the game's and put one half back.
 */
import type { TypeRule } from '#lib/core/data/ruleset/types.ts';

/** One side as the file has it, which may not read yet. */
export type DraftTeam = Readonly<Record<string, unknown>>;

export type TeamHalf = 'sides' | 'wins';

/** The keys of a side that say how it wins. */
const WIN_KEYS: ReadonlySet<string> = new Set(['win', 'winsAlone']);

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

export const draftTeams = (part: unknown): DraftTeam[] =>
	Array.isArray(part) ? part.map((team) => (isObject(team) ? team : {})) : [];

const halfOf = (team: DraftTeam, half: TeamHalf) =>
	Object.fromEntries(
		Object.entries(team).filter(([key]) => WIN_KEYS.has(key) === (half === 'wins'))
	);

/** The value as text, whatever order its keys are in. */
const textOf = (value: unknown): string =>
	JSON.stringify(value, (_, v: unknown) =>
		isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v
	);

/** Whether one half of the sides differs from the game's. */
export const halfChanged = (own: unknown, base: unknown, half: TeamHalf): boolean =>
	textOf(draftTeams(own).map((team) => halfOf(team, half))) !==
	textOf(draftTeams(base).map((team) => halfOf(team, half)));

/** The sides with one half as the game has it; none when nothing is changed then. */
export function halfRestored(own: unknown, base: unknown, half: TeamHalf): DraftTeam[] | undefined {
	const mine = draftTeams(own);
	const game = draftTeams(base);
	const idOf = (team: DraftTeam) => team.id;
	const next =
		half === 'sides'
			? game.map((team) => {
					const was = mine.find((m) => idOf(m) === idOf(team));
					return was ? { ...halfOf(team, 'sides'), ...halfOf(was, 'wins') } : team;
				})
			: mine.map((team) => {
					const was = game.find((g) => idOf(g) === idOf(team));
					return was ? { ...halfOf(team, 'sides'), ...halfOf(was, 'wins') } : team;
				});
	return textOf(next) === textOf(game) ? undefined : next;
}

/** What a side needs to win, one kind of it at a time (`data/ruleset/parts/alignments.ts`). */
export const WIN_KINDS = ['eliminatedTag', 'matchesOthers', 'aliveAtMost'] as const;
export type WinKind = (typeof WIN_KINDS)[number];

/** The kind a condition is, when it reads as one. */
export const winKind = (win: unknown): WinKind | undefined =>
	isObject(win) ? WIN_KINDS.find((kind) => kind in win) : undefined;

/** How many are left alive when a new `aliveAtMost` starts: two, a werewolf and one other. */
const FEW = 2;

/** A new condition of a kind, on the first type given when it asks about one. */
export function newWin(kind: WinKind, types: readonly Pick<TypeRule, 'id'>[]): DraftTeam {
	if (kind === 'matchesOthers') return { matchesOthers: true };
	return kind === 'aliveAtMost' ? { aliveAtMost: FEW } : { eliminatedTag: types[0]?.id ?? '' };
}
