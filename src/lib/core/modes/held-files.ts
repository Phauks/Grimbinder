/**
 * The game modes and special rules a game of one's own comes with (Trevor, 2026-12-18: a game
 * designer that holds "game modes, special rules"; 2026-12-22, picked B: one "Modes and rules"
 * section). They are in the game's own file as `modesAndRules`, one list, since a mode and a rule
 * are one format and the file's parts say which it is (`fileKind`). Each is a file like any
 * other but for `games`: it belongs to the game that holds it, so it names none.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { StackedPick } from './combine.ts';
import type { GameNames } from './games.ts';
import type { GameFile, GameMode, SpecialRule } from './types.ts';

/** A mode or rule inside its game's file. */
export type HeldFile = Omit<GameMode, 'games'> | Omit<SpecialRule, 'games'>;

/** A held file as a file of its own, written for the game that holds it. */
export const heldAlone = (
	file: Record<string, unknown>,
	game: { id: string; version: number }
): Record<string, unknown> => ({ ...file, games: [{ id: game.id, version: game.version }] });

/** A file as its game holds it, without the games it names, or a revision: it has its game's. */
export function heldIn(file: Record<string, unknown>): Record<string, unknown> {
	const rest = { ...file };
	delete rest.games;
	delete rest.revision;
	return rest;
}

/**
 * Reads a game's `modesAndRules`, adding each problem under its path. `read` is the reader of any
 * mode or rule file (`parseModeOrRule`), told the game by name.
 */
export function readHeldFiles(
	value: unknown,
	game: { id: string; version: number },
	read: (file: Record<string, unknown>) => { file?: StackedPick; issues: readonly string[] },
	add: (path: string, message: string) => void
): HeldFile[] {
	if (value === undefined) return [];
	if (!Array.isArray(value)) {
		add('modesAndRules', 'must be a list of modes and rules');
		return [];
	}
	const ids = new Set<string>();
	return value.flatMap((raw, i) => {
		const path = `modesAndRules[${i}]`;
		if (!isObject(raw)) {
			add(path, 'must be a game mode or special rule');
			return [];
		}
		if (raw.games !== undefined) add(`${path}.games`, 'the game holds it, so it names no game');
		if (typeof raw.id === 'string' && raw.id) {
			if (ids.has(raw.id)) add(`${path}.id`, `names ${raw.id} twice`);
			ids.add(raw.id);
		}
		const { file, issues } = read(heldAlone(raw, game));
		for (const issue of issues) {
			const at = issue.indexOf(': ');
			add(`${path}.${issue.slice(0, at)}`, issue.slice(at + 2));
		}
		return file ? [heldIn({ ...file }) as unknown as HeldFile] : [];
	});
}

/** The game's name and parts, for a file inside it. */
export const heldGameNames =
	(id: string, game: ReturnType<GameNames>): GameNames =>
	(named) =>
		named === id ? game : undefined;

/** The id a held file goes by outside its game, so two games may each have a "Silent night". */
const heldId = (game: string, id: string): string => `${game}-${id}`;

/** The modes and rules a game comes with, as New game lists and plays them. */
export function gamePicks(file: Pick<GameFile, 'id' | 'version' | 'modesAndRules'>): StackedPick[] {
	const held = file.modesAndRules ?? [];
	const own = new Set(held.map((f) => f.id));
	const outside = (ids: string[] | undefined) =>
		ids?.map((id) => (own.has(id) ? heldId(file.id, id) : id));
	return held.map((f) => {
		const { conflictsWith: c } = f;
		return {
			...f,
			id: heldId(file.id, f.id),
			games: [{ id: file.id, version: file.version }],
			...(c
				? {
						conflictsWith: {
							...(c.modes ? { modes: outside(c.modes) } : {}),
							...(c.rules ? { rules: outside(c.rules) } : {})
						}
					}
				: {})
		} as StackedPick;
	});
}
