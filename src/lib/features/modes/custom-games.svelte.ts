/**
 * Games people make themselves in the Mode builder (Trevor, 2026-12-17: one builder makes games
 * and modes), kept on this device as custom modes and rules are (custom-rules.svelte.ts). A
 * stored game that no longer reads is dropped.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { type GameFile } from '#lib/core/modes/index.ts';
import { readGameFile, stampRevision } from '#lib/core/modes/kept-files.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { itemTests } from './item-tests.svelte.ts';

const KEY = 'grim-games:custom-games:v1';

function read(): GameFile[] {
	const raw = readStored(KEY);
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((g) => {
		const parsed = readGameFile(g);
		return parsed.ok && !rulesetById(parsed.game.id) ? [parsed.game] : [];
	});
}

let list = $state.raw<GameFile[]>(read());

/** Account sync's hook (game-files-sync.svelte.ts): told of every change made here. */
let onChange: ((before: readonly GameFile[], next: readonly GameFile[]) => void) | undefined;

function write(next: GameFile[], { fromAccount = false } = {}) {
	const before = list;
	list = next;
	if (!fromAccount) onChange?.(before, next);
	// Storage blocked: the game stays for this visit only.
	writeStored(KEY, next.map(stampRevision));
}

export const customGames = {
	get list(): readonly GameFile[] {
		return list;
	},
	/** Saves a checked game file, replacing one of the same id. */
	add(value: unknown, known?: ReadonlySet<CharacterId>) {
		const parsed = readGameFile(value, known);
		if (!parsed.ok) return parsed;
		if (rulesetById(parsed.game.id))
			return { ok: false as const, issues: ['id: is a built-in game; give your game its own id'] };
		write([...list.filter((g) => g.id !== parsed.game.id), parsed.game]);
		return parsed;
	},
	remove(id: string): void {
		write(list.filter((g) => g.id !== id));
		itemTests.set(id, undefined);
	},
	/** Shows the account's games here (account sync); never sent back. */
	show(next: GameFile[]): void {
		write(next, { fromAccount: true });
	},
	/** Account sync follows every change made here. */
	onChange(listener: (before: readonly GameFile[], next: readonly GameFile[]) => void): void {
		onChange = listener;
	}
};
