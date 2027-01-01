/**
 * The files `kept-files/` keeps of each revision (Trevor, 2026-12-22: "Only when older files must
 * be converted"): real files of every kind, each with what it read as. The test reads them all
 * with this build; `npm run format:freeze` writes the next one when the revision goes up.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { ASK_PARTS } from '#lib/core/data/ruleset/ask-parts.ts';
import { BLUFF_PARTS } from '#lib/core/data/ruleset/bluff-parts.ts';
import { ELECTION_PARTS } from '#lib/core/data/ruleset/election-parts.ts';
import { PLACE_PARTS } from '#lib/core/data/ruleset/place-parts.ts';
import { QUICK_PARTS } from '#lib/core/data/ruleset/quick-parts.ts';
import { ROOMS_PARTS } from '#lib/core/data/ruleset/rooms-parts.ts';
import { tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
import { TRICK_PARTS } from '#lib/core/data/ruleset/trick-parts.ts';
import { WORD_PARTS } from '#lib/core/data/ruleset/word-parts.ts';
import { NIGHT_PARTS } from '#lib/core/data/ruleset/night-parts.ts';
import { GAME_PARTS, type GamePartKey } from '#lib/core/data/ruleset/parts/index.ts';
import { fileKind } from './file-kind.ts';
import {
	readAnyGameFile,
	readGameModeFile,
	readSpecialRuleFile,
	stampRevision
} from './kept-files.ts';
import { MINIMAL_EXAMPLE } from './mode-guide.ts';
import { ALL_MODES } from '#lib/core/testing/game-modes/index.ts';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const KEPT_DIR = new URL('./kept-files/', import.meta.url);
const RULESETS = new URL('../data/ruleset/', import.meta.url);
const GAME_FILES = new URL('../testing/games/', import.meta.url);

/** A file as it was written, and what it reads as, left out when that is the file itself. */
export interface FrozenFile {
	file: Record<string, unknown>;
	reads?: unknown;
}

/** The revisions with frozen files, oldest first. */
export const frozenRevisions = (): number[] =>
	readdirSync(KEPT_DIR)
		.flatMap((name) => /^revision-(\d+)\.json$/.exec(name)?.[1] ?? [])
		.map(Number)
		.sort((a, b) => a - b);

export const frozenPath = (revision: number): URL => new URL(`revision-${revision}.json`, KEPT_DIR);

export const frozenFiles = (revision: number): FrozenFile[] =>
	JSON.parse(readFileSync(frozenPath(revision), 'utf8')) as FrozenFile[];

/** The file as it reads now, as its kind reads, or its problems. */
export function readFrozen(file: unknown): unknown {
	const kind = fileKind(file);
	const read =
		kind === 'game'
			? readAnyGameFile(file)
			: kind === 'game-mode'
				? readGameModeFile(file)
				: readSpecialRuleFile(file);
	if (!read.ok) return { issues: read.issues };
	return plain('game' in read ? read.game : 'mode' in read ? read.mode : read.rule);
}

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value)) as unknown;

/** The file without its stamp: what one that reads unchanged reads as. */
export function unstampedFile(file: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(file).filter(([key]) => key !== 'revision'));
}

const TABLE_PARTS = {
	election: ELECTION_PARTS,
	'one-night': NIGHT_PARTS,
	word: WORD_PARTS,
	ask: ASK_PARTS,
	place: PLACE_PARTS,
	bluff: BLUFF_PARTS,
	quick: QUICK_PARTS,
	rooms: ROOMS_PARTS,
	trick: TRICK_PARTS
};

/** Two entries of a list: a rulebook's shape is what is kept, not its words. */
const shortened = (part: unknown): unknown => (Array.isArray(part) ? part.slice(0, 2) : part);

/** The JSON files in a folder whose names match, in order. */
const jsonIn = (folder: URL, name: RegExp): Record<string, unknown>[] =>
	readdirSync(folder)
		.filter((file) => name.test(file))
		.sort()
		.map(
			(file) => JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as Record<string, unknown>
		);

/** Every game, the app's and our Workshop's, as a file of someone's own, its parts as written. */
function games(): Record<string, unknown>[] {
	return [
		...jsonIn(RULESETS, /^[a-z-]+\.json$/),
		...jsonIn(GAME_FILES, /\.game\.json$/).map(({ id, name, game }) => ({
			id: String(id).replace('wildheart-', ''),
			name,
			...(game as object)
		}))
	].map((raw: Record<string, unknown>) => {
		// Only a game on the board has setup sections of its own.
		const kind = tableKindOf(raw);
		const board = kind === undefined;
		const parts = kind ? TABLE_PARTS[kind] : GAME_PARTS;
		return {
			kind: 'game',
			format: GAME_MODE_FORMAT,
			id: `my-${String(raw.id)}`,
			name: `My ${String(raw.name)}`,
			version: 1,
			categories: ['Our games'],
			sources: [],
			...(board ? { setup: {} } : {}),
			game: Object.fromEntries(
				Object.entries(raw).flatMap(([key, part]) =>
					key in parts ? [[key, key === 'rulebook' ? shortened(part) : part]] : []
				)
			)
		};
	});
}

const requiredParts = (game: unknown): Record<string, unknown> =>
	Object.fromEntries(
		Object.entries(game as Record<string, unknown>).filter(
			([key]) => GAME_PARTS[key as GamePartKey].fallback === undefined
		)
	);

/** One file of every kind and shape the format has, stamped with this revision. */
export function sampleFiles(): Record<string, unknown>[] {
	const own = games();
	const wolves = own.find((game) => game.id === 'my-bar-the-doors')!;
	const samples = [
		...ALL_MODES,
		...SPECIAL_RULES,
		MINIMAL_EXAMPLE,
		// A mode that changes parts of its game.
		{
			...MINIMAL_EXAMPLE,
			id: 'open-vote',
			name: 'Open vote',
			setup: {},
			game: { day: { kind: 'none' }, nominations: { perDay: 2 } }
		},
		// A special rule played as a Fabled, with its token and a rules block.
		{
			...SPECIAL_RULES[0],
			id: 'my-fabled',
			name: 'My Fabled',
			group: 'fabled',
			token: { ability: 'One more player than usual.', reminders: ['Used'], firstNight: 3 }
		},
		...own,
		// A game with only the parts every game must set, so the defaults of the rest are kept too.
		{ ...wolves, id: 'my-bare', game: requiredParts(wolves.game) },
		// A game that holds characters, a script and an info token of its own.
		{
			...wolves,
			id: 'my-village',
			characters: [
				{ id: 'watcher', name: 'Watcher', team: 'villager', ability: 'Each night, look.' },
				{ id: 'fang', name: 'Fang', team: 'werewolf', ability: 'Each night, bite.' }
			],
			scripts: [
				{ id: 'first', name: 'First night', author: 'Ann', characters: ['fang', 'watcher'] }
			],
			infoTokens: [
				{ id: 'pack', text: 'This is your pack', group: 'info', asks: { characters: 3 } }
			]
		}
	];
	return samples.map((file) => plain(stampRevision(file)) as Record<string, unknown>);
}
