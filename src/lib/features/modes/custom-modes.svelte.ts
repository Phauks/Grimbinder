/**
 * Game modes people add themselves (Trevor, 2026-10-17: every part of a mode can be
 * inspected "to make it easier for ppl to add their own"): a mode file pasted or uploaded
 * on New game, checked with parseGameMode and kept on this device. The key carries a
 * version; a stored mode is upgraded from the revision it was saved in (kept-files.ts), and
 * one that still doesn't read is dropped, never half-used.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	GAME_MODES,
	gameFit,
	gameModeById,
	STANDARD,
	type GameMode
} from '#lib/core/modes/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { knownFor } from '#lib/core/modes/games.ts';
import { readGameModeFile, stampRevision } from '#lib/core/modes/kept-files.ts';
import { betaName } from './game-fit.ts';
import { heldModes } from './held-picks.ts';
import { itemTests } from './item-tests.svelte.ts';

const KEY = 'grim-games:custom-modes:v1';

function read(): GameMode[] {
	const raw = readStored(KEY);
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((m) => {
		const parsed = readGameModeFile(m);
		return parsed.ok && !gameModeById(parsed.mode.id) ? [parsed.mode] : [];
	});
}

let list = $state.raw<GameMode[]>(read());

/** Account sync's hook (game-files-sync.svelte.ts): told of every change made here. */
let onChange: ((before: readonly GameMode[], next: readonly GameMode[]) => void) | undefined;

function write(next: GameMode[], { fromAccount = false } = {}) {
	const before = list;
	list = next;
	if (!fromAccount) onChange?.(before, next);
	// Storage blocked: the mode stays for this visit only.
	// The stored copy carries the format revision; the list holds what was read.
	writeStored(KEY, next.map(stampRevision));
}

export const customModes = {
	get list(): readonly GameMode[] {
		return list;
	},
	/** Checks a mode file and saves it, replacing one of the same id. */
	add(
		text: string,
		known?: ReadonlySet<CharacterId>
	): { ok: true; mode: GameMode } | { ok: false; issues: string[] } {
		let value: unknown;
		try {
			value = JSON.parse(text);
		} catch (e) {
			return { ok: false, issues: [`(file): ${e instanceof Error ? e.message : 'not JSON'}`] };
		}
		const parsed = readGameModeFile(value, knownFor(value, known));
		if (!parsed.ok) return parsed;
		if (gameModeById(parsed.mode.id))
			return { ok: false, issues: ['id: is a built-in mode; give your mode its own id'] };
		write([...list.filter((m) => m.id !== parsed.mode.id), parsed.mode]);
		return parsed;
	},
	remove(id: string): void {
		write(list.filter((m) => m.id !== id));
		itemTests.set(id, undefined);
	},
	/** Shows the account's modes here (account sync); never sent back. */
	show(next: GameMode[]): void {
		write(next, { fromAccount: true });
	},
	/** Account sync follows every change made here. */
	onChange(listener: (before: readonly GameMode[], next: readonly GameMode[]) => void): void {
		onChange = listener;
	}
};

/** A built-in mode, one added on this device, or one a game of one's own comes with. */
export function findMode(id: string): GameMode | undefined {
	const own = gameModeById(id) ?? list.find((m) => m.id === id);
	return own ?? heldModes().find((m) => m.id === id);
}

/** Built-in modes then this device's own, for the Game modes tab. */
export function allModes(): readonly GameMode[] {
	return [...GAME_MODES, ...list];
}

/**
 * The Game mode drop-down's options, Standard first: New game's own and the room vote's.
 * Every mode but Standard is marked Beta (Trevor, 2026-12-16: "mark alternative
 * (non-standard) game modes as Beta"), in its name, so the closed drop-down says so too.
 * Given the game being set up, only modes written for it are offered (`keep` stays, marked, so
 * the drop-down still shows the chosen one), each marked when written for other rules.
 */
export function modeOptions(ruleset?: Ruleset, keep?: string): { value: string; label: string }[] {
	const modes = [STANDARD, ...allModes().filter((m) => m.id !== STANDARD.id)];
	return modes
		.filter((m) => !ruleset || m.id === keep || gameFit(m, ruleset) !== 'other-game')
		.map((m) => ({
			value: m.id,
			label: m.id === STANDARD.id ? m.name : betaName(m, ruleset)
		}));
}
