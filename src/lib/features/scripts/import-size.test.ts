import { describe, expect, it } from 'vitest';
import { ART_PACK_KIND } from '#lib/core/art/art-pack.ts';
import { SOUND_PACK_KIND } from '#lib/core/sound/sound-pack.ts';
import { MAX_IMPORT_SIZE, tooLargeToImport } from './import-size.ts';

/** `json` made `size` characters long by the spaces around it. */
const sized = (json: unknown, size: number) => JSON.stringify(json).padEnd(size);
const script = [{ id: '_meta', name: 'Dusk' }, 'cardcounter'];

describe('how large a file Import takes', () => {
	it('is 2 MB for a script, which may hold its pictures', () => {
		expect(tooLargeToImport(sized(script, 2_000_000))).toBe(false);
		expect(tooLargeToImport(sized(script, 2_000_001))).toBe(true);
	});

	it('leaves a pack to its own reader, which says how large it may be', () => {
		for (const pack of [{ kind: ART_PACK_KIND }, { kind: SOUND_PACK_KIND }]) {
			expect(tooLargeToImport(sized(pack, 9_000_000))).toBe(false);
			expect(tooLargeToImport(sized(pack, 16_000_001))).toBe(true);
		}
	});

	it('is 64 MB for a Tabletop Simulator table', () => {
		const table = sized({ SaveName: 'Dusk', ObjectStates: [] }, 3_000_000);
		expect(tooLargeToImport(table)).toBe(false);
		expect(tooLargeToImport(table, MAX_IMPORT_SIZE + 1)).toBe(true);
	});

	it('stays 1 MB for anything else', () => {
		expect(tooLargeToImport(sized({ name: 'Dusk' }, 1_000_000))).toBe(false);
		expect(tooLargeToImport(sized({ name: 'Dusk' }, 1_000_001))).toBe(true);
		expect(tooLargeToImport('a'.repeat(1_000_001))).toBe(true);
	});
});
