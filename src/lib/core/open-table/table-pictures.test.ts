import { describe, expect, it } from 'vitest';
import type { FilePiece } from './loaded.ts';
import { pictureCopies, withLinks, withPictures } from './table-pictures.ts';

const SHEET = 'https://example.org/sheet.png';
const MAP = 'https://example.org/map.png';
const square = (at: number) => ({ columns: 10, rows: 7, at });
const card = (at: number) => ({
	front: { words: `Card ${at}`, picture: { file: SHEET, square: square(at) } },
	back: { words: 'Shops' }
});
const PIECES: FilePiece[] = [
	{
		shape: 'board',
		x: 80,
		y: 50,
		turn: 0,
		size: { width: 60, height: 30 },
		pile: [{ front: { picture: { file: MAP, over: true } }, back: {} }]
	},
	// The last is alone in its part of the sheet.
	{ shape: 'card', x: 20, y: 50, turn: 0, down: true, pile: [card(0), card(14), card(69)] },
	{
		shape: 'bag',
		x: 120,
		y: 50,
		turn: 0,
		pile: [{ front: { words: 'Spare cards' }, back: {} }],
		inside: [{ shape: 'card', pile: [card(33)] }]
	}
];

/** Every copy in a room, each under a name of its own. */
const inRoom = () =>
	new Map(pictureCopies(PIECES).map((copy, at) => [copy, String(at).repeat(64).slice(0, 64)]));

describe('a table that was out, as a file again', () => {
	it('has each picture at the link it was copied from', () => {
		const files = inRoom();
		const out = withPictures(
			PIECES,
			new Map([...files].map(([{ key }, file]) => [key, { file, ratio: 2 }]))
		);
		expect(JSON.stringify(out)).not.toContain('example.org');
		const links = Object.fromEntries([...files].map(([copy, file]) => [file, copy]));
		const moved = out.toReversed().map((piece) => ({ ...piece, rev: 3 }));
		expect(withLinks(moved, links)).toEqual({ pieces: PIECES, missing: 0 });
	});

	it('leaves out a picture with no link, and counts each once', () => {
		const files = inRoom();
		const out = withPictures(
			PIECES,
			new Map([...files].map(([{ key }, file]) => [key, { file, ratio: 2 }]))
		);
		const { pieces, missing } = withLinks(out, {});
		expect(missing).toBe(files.size);
		expect(pieces[1].pile[0].front).toEqual({ words: 'Card 0' });
	});
});
