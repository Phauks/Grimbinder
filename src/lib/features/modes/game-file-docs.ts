/**
 * A game, game mode or special rule as one account document (game-files-sync.svelte.ts): the
 * file with its format revision, read back with the readers that check a file pasted or
 * downloaded (kept-files.ts), and beside it the item's own tests file (M100), as a Workshop
 * version keeps them.
 */
import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
import { gameModeById, specialRuleById } from '#lib/core/modes/index.ts';
import {
	readAnyGameFile,
	readGameModeFile,
	readSpecialRuleFile,
	stampRevision
} from '#lib/core/modes/kept-files.ts';
import { docIdFor } from '#lib/features/account/sync/doc-id.ts';
import { isBuiltInGame } from './custom-games.svelte.ts';
import type { TestsById } from './item-tests.svelte.ts';

export type Item = (
	| { type: 'game'; file: AnyGameFile }
	| { type: 'mode'; file: GameMode }
	| { type: 'rule'; file: SpecialRule }
) & {
	/** Its tests file; left out when it has none. */
	tests?: unknown;
};

export interface Lists {
	games: readonly AnyGameFile[];
	modes: readonly GameMode[];
	rules: readonly SpecialRule[];
	/** Their tests files, by item id. */
	tests: TestsById;
}

const testsIn = (tests: TestsById, id: string) =>
	Object.hasOwn(tests, id) ? { tests: tests[id] } : {};

export const items = ({ games, modes, rules, tests }: Lists): Item[] => [
	...games.map((file): Item => ({ type: 'game', file, ...testsIn(tests, file.id) })),
	...modes.map((file): Item => ({ type: 'mode', file, ...testsIn(tests, file.id) })),
	...rules.map((file): Item => ({ type: 'rule', file, ...testsIn(tests, file.id) }))
];

/**
 * One item in a document body; undefined when this build can't read it. A body always says
 * whether the item has tests (null for none), so one that says nothing, sent by a device still
 * on a build from before tests were synced, leaves `here`, this device's own tests, as they are.
 */
export function fromBody(body: unknown, here: TestsById): Item | undefined {
	const item = fileIn(body);
	if (!item) return undefined;
	const { tests } = body as { tests?: unknown };
	if (tests === undefined) return { ...item, ...testsIn(here, item.file.id) };
	return tests === null ? item : { ...item, tests };
}

function fileIn(body: unknown): Item | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const { type, file } = body as { type?: unknown; file?: unknown };
	switch (type) {
		case 'game': {
			const read = readAnyGameFile(file);
			return read.ok && !isBuiltInGame(read.game.id) ? { type, file: read.game } : undefined;
		}
		case 'mode': {
			const read = readGameModeFile(file);
			return read.ok && !gameModeById(read.mode.id) ? { type, file: read.mode } : undefined;
		}
		case 'rule': {
			const read = readSpecialRuleFile(file);
			return read.ok && !specialRuleById(read.rule.id) ? { type, file: read.rule } : undefined;
		}
		default:
			return undefined;
	}
}

export const toBody = (item: Item) => ({
	type: item.type,
	file: stampRevision(item.file),
	tests: item.tests ?? null
});

/** `game-`, `mode-` or `rule-` and the file's own id. */
export const docId = (item: Item) => docIdFor(`${item.type}-`, item.file.id);
