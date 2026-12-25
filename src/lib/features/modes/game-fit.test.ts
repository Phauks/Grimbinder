import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { gameLine } from './game-fit.ts';

describe('the games a file is written for, as Inspect names them', () => {
	const { id, name, version, fitsFrom = version } = MAIN_GAME;
	const now = (written: number) =>
		`${name}, version ${written} (this app plays version ${version})`;

	it('leaves the version out while the file still fits', () => {
		expect(gameLine({ id, version })).toBe(name);
		expect(gameLine({ id, version: fitsFrom })).toBe(name);
	});

	it('says both versions once it may not', () => {
		expect(gameLine({ id, version: fitsFrom - 1 })).toBe(now(fitsFrom - 1));
		expect(gameLine({ id, version: version + 1 })).toBe(now(version + 1));
	});

	it('names a game this device doesn’t have by its id', () => {
		expect(gameLine({ id: 'our-own-game', version: 2 })).toBe('our-own-game');
	});
});
