import { describe, expect, it } from 'vitest';
import { readDataPack } from '#lib/core/word-games/data-pack.ts';
import { QUESTION_PACK, WORD_PACK } from './packs.ts';

describe('the data packs published for the word games', () => {
	it('read as packs, with nothing changed or left out', () => {
		for (const pack of [WORD_PACK, QUESTION_PACK])
			expect(readDataPack(pack)).toEqual({ ok: true, pack });
	});
});
