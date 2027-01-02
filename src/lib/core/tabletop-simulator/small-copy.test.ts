import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SMALL_SIDE, seemsSolid, smallCopyLink } from './small-copy.ts';

const STEAM = 'https://steamusercontent-a.akamaihd.net/ugc/12/AB/';

describe('smallCopyLink', () => {
	it('asks Steam for a copy that fits the side', () => {
		expect(smallCopyLink(STEAM, SMALL_SIDE.whole)).toBe(
			`${STEAM}?imw=1920&imh=1920&ima=fit&impolicy=Letterbox&letterbox=false`
		);
	});
	it('asks no other site', () => {
		expect(smallCopyLink('https://i.imgur.com/a.png', 1920)).toBeUndefined();
		expect(smallCopyLink('not a link', 1920)).toBeUndefined();
	});
});

const chunk = (kind: string, data: Uint8Array): number[] => {
	const length = new Uint8Array(4);
	new DataView(length.buffer).setUint32(0, data.length);
	return [...length, ...new TextEncoder().encode(kind), ...data, 0, 0, 0, 0];
};

interface Made {
	colours?: number;
	depth?: number;
	/** The first row as a PNG has it: its filter, then its bytes. */
	row: number[];
	width?: number;
	extra?: number[];
}
/** A PNG's start, with `row` and then a lot more. */
function png({ colours = 6, depth = 8, row, width = (row.length - 1) / 4, extra = [] }: Made) {
	const head = new Uint8Array(13);
	new DataView(head.buffer).setUint32(0, width);
	head.set([depth, colours, 0, 0, 0], 8);
	const rest = Uint8Array.from({ length: 50_000 }, (_, at) => (at * at * 31) % 251);
	const data = new Uint8Array(deflateSync(new Uint8Array([...row, ...rest])));
	const whole = [
		...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
		...chunk('IHDR', head),
		...extra,
		...chunk('IDAT', data)
	];
	return new Uint8Array(whole);
}

describe('seemsSolid', () => {
	it('knows a JPEG is solid, and is unsure of anything else', async () => {
		expect(await seemsSolid(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
		expect(await seemsSolid(new TextEncoder().encode('<html></html>'))).toBe(false);
		expect(await seemsSolid(new Uint8Array())).toBe(false);
	});
	it.each([
		['as it is', [0, 9, 9, 9, 255, 8, 8, 8, 255], true],
		['as it is, one see-through', [0, 9, 9, 9, 255, 8, 8, 8, 0], false],
		['less the one before', [1, 9, 9, 9, 255, 8, 8, 8, 0], true],
		['less the one before, one see-through', [1, 9, 9, 9, 255, 8, 8, 8, 1], false],
		['less half the one before', [3, 9, 9, 9, 255, 8, 8, 8, 128], true],
		['less the nearest', [4, 9, 9, 9, 255, 8, 8, 8, 0], true]
	])('reads the first row written %s', async (_, row, solid) => {
		expect(await seemsSolid(png({ row }))).toBe(solid);
	});
	it('reads it from a part of the picture', async () => {
		const whole = png({ row: [0, 9, 9, 9, 255, 8, 8, 8, 255] });
		expect(await seemsSolid(whole.slice(0, whole.length / 2))).toBe(true);
		expect(await seemsSolid(whole.slice(0, 50))).toBe(false);
	});
	it('takes a picture with no see-through colours as solid, unless it names one', async () => {
		const row = [0, 1, 2, 3];
		expect(await seemsSolid(png({ colours: 2, row, width: 1 }))).toBe(true);
		const extra = chunk('tRNS', new Uint8Array([0]));
		expect(await seemsSolid(png({ colours: 3, row, width: 3, extra }))).toBe(false);
	});
	it('is unsure of a picture it can not read', async () => {
		expect(await seemsSolid(png({ depth: 16, row: [0, 9, 9, 9, 255] }))).toBe(false);
	});
});
