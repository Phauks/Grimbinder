/**
 * A game keeps the custom mode it started with (Trevor, 2026-12-17, from Tabletop Simulator:
 * a game in progress never changes version).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_MODE_REVISION } from '#lib/core/modes/guide-fields.ts';
import { STANDARD } from '#lib/core/modes/index.ts';
import { modeOfRecord, readGameMode, writeGameMode } from './game-mode-store.ts';
import { customModes } from './custom-modes.svelte.ts';

const store = new Map<string, string>();
Object.assign(globalThis, {
	localStorage: {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k)
	}
});

const mine = (name: string) =>
	JSON.stringify({ ...STANDARD, id: 'my-mode', name, revision: GAME_MODE_REVISION });

describe('the mode a game started with', () => {
	beforeEach(() => store.clear());

	it('stays as it was when the custom mode changes or goes', () => {
		expect(customModes.add(mine('First')).ok).toBe(true);
		writeGameMode('g1', {
			modeId: 'my-mode',
			stacked: [],
			restrictions: { banned: [], allowed: [] }
		});
		expect(customModes.add(mine('Second')).ok).toBe(true);
		expect(modeOfRecord(readGameMode('g1')).name).toBe('First');
		customModes.remove('my-mode');
		expect(modeOfRecord(readGameMode('g1')).name).toBe('First');
	});

	it('keeps no copy of a built-in mode', () => {
		writeGameMode('g2', {
			modeId: STANDARD.id,
			stacked: [],
			restrictions: { banned: [], allowed: [] }
		});
		expect(readGameMode('g2')?.mode).toBeUndefined();
		expect(modeOfRecord(readGameMode('g2')).id).toBe(STANDARD.id);
	});
});
