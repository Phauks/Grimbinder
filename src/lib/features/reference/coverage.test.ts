import { describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	CHARACTER_COVERAGE,
	DERIVED_FIELDS,
	ENTRY_COVERAGE,
	type Shown
} from './coverage.test-support.ts';
import { FIELD_IDS } from './fields.ts';

const columns = (map: Record<string, Shown>) =>
	Object.values(map).filter(
		(shown): shown is (typeof FIELD_IDS)[number] => typeof shown === 'string'
	);

// Last Orders' characters as its file has them; `team` is read into `type`.
const raw = lastOrders.characters as Record<string, unknown>[];
// Its jinxes are the reference entry's own.
const RAW_TO_CHARACTER: Record<string, string> = { team: 'type', jinxes: 'rules' };

describe('Character reference table coverage', () => {
	it('names only real table columns', () => {
		for (const field of [
			...columns(CHARACTER_COVERAGE),
			...columns(ENTRY_COVERAGE),
			...DERIVED_FIELDS
		]) {
			expect(FIELD_IDS).toContain(field);
		}
	});

	it('gives every table column a piece of data to show', () => {
		const used = new Set([
			...columns(CHARACTER_COVERAGE),
			...columns(ENTRY_COVERAGE),
			...DERIVED_FIELDS
		]);
		expect(FIELD_IDS.filter((id) => !used.has(id))).toEqual([]);
	});

	it("covers every key in the game's character data", () => {
		const keys = new Set(raw.flatMap((role) => Object.keys(role)));
		const missing = [...keys]
			.map((key) => RAW_TO_CHARACTER[key] ?? key)
			.filter((key) => !(key in CHARACTER_COVERAGE));
		expect(missing).toEqual([]);
	});

	it('covers every key the parsed characters carry', () => {
		const keys = new Set(testGameData().characters.flatMap((character) => Object.keys(character)));
		expect([...keys].filter((key) => !(key in CHARACTER_COVERAGE))).toEqual([]);
	});
});
