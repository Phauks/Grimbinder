import { describe, expect, it } from 'vitest';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { keptHash, keptIn, keptName, packedTableText, unpacked } from './kept-pictures.ts';
import { readSavedTable, type SavedTable } from './table-file.ts';

const BYTES = Uint8Array.from('\x89PNG\r\n\x1a\nA picture', (letter) => letter.charCodeAt(0));
const URL = `data:image/png;base64,${btoa(String.fromCharCode(...BYTES))}`;
const HASH = await sha256Hex(BYTES);

function tableWith(file: string): SavedTable {
	const read = readSavedTable({
		kind: 'table',
		format: 1,
		id: 'shops',
		name: 'Shops',
		size: { width: 160, height: 100 },
		pieces: [
			{ shape: 'card', x: 20, y: 20, turn: 0, pile: [{ front: { picture: { file } }, back: {} }] },
			{
				shape: 'bag',
				x: 60,
				y: 20,
				turn: 0,
				pile: [{ front: {}, back: {} }],
				inside: [{ shape: 'token', pile: [{ front: { picture: { file } }, back: {} }] }]
			}
		]
	});
	if (!read.ok) throw new Error(read.problem);
	return read.table;
}

describe('pictures from a device', () => {
	it('are named by their bytes, in a table and in a bag on it', () => {
		const table = tableWith(keptName(HASH));
		expect([...keptIn(table.pieces)]).toEqual([HASH]);
		expect(table.pieces[1].inside?.[0].pile[0].front.picture?.file).toBe(keptName(HASH));
		expect(keptHash('https://example.org/a.png')).toBeUndefined();
		expect(tableWith('kept:../secret').pieces[0].pile[0].front.picture).toBeUndefined();
	});

	it('go with a file and come out of it as they were', async () => {
		const table = tableWith(keptName(HASH));
		const file = JSON.parse(packedTableText(table, { [HASH]: URL }));
		const out = await unpacked(file);
		expect(out.pictures).toEqual([{ hash: HASH, type: 'image/png', bytes: BYTES }]);
		expect(readSavedTable(out.table)).toEqual({ ok: true, table });
	});

	it('leaves out one that is something else', async () => {
		const table = tableWith(keptName(HASH));
		const page = `data:image/png;base64,${btoa('<html>')}`;
		const pictures = { [HASH]: page, ['0'.repeat(64)]: URL, other: 7 };
		expect((await unpacked({ ...table, pictures })).pictures).toEqual([]);
		expect((await unpacked('no table')).pictures).toEqual([]);
	});
});
