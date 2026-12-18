/**
 * A game, game mode or special rule as one account document (game-files-sync.svelte.ts): the
 * file with its format revision, read back with the readers that check a file pasted or
 * downloaded (kept-files.ts).
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { GameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
import { gameModeById, specialRuleById } from '#lib/core/modes/index.ts';
import {
	readGameFile,
	readGameModeFile,
	readSpecialRuleFile,
	stampRevision
} from '#lib/core/modes/kept-files.ts';
import { docIdFor } from '#lib/features/account/sync/doc-id.ts';

export type Item =
	| { type: 'game'; file: GameFile }
	| { type: 'mode'; file: GameMode }
	| { type: 'rule'; file: SpecialRule };

export interface Lists {
	games: readonly GameFile[];
	modes: readonly GameMode[];
	rules: readonly SpecialRule[];
}

export const items = ({ games, modes, rules }: Lists): Item[] => [
	...games.map((file): Item => ({ type: 'game', file })),
	...modes.map((file): Item => ({ type: 'mode', file })),
	...rules.map((file): Item => ({ type: 'rule', file }))
];

/** One file in a document body; undefined when this build can't read it. */
export function fromBody(body: unknown): Item | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const { type, file } = body as { type?: unknown; file?: unknown };
	switch (type) {
		case 'game': {
			const read = readGameFile(file);
			return read.ok && !rulesetById(read.game.id) ? { type, file: read.game } : undefined;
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

export const toBody = (item: Item) => ({ type: item.type, file: stampRevision(item.file) });

/** `game-`, `mode-` or `rule-` and the file's own id. */
export const docId = (item: Item) => docIdFor(`${item.type}-`, item.file.id);
