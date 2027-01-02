import { describe, expect, it } from 'vitest';
import { doc, double, int, named, string, writeBson } from './bson.test-support.ts';
import { BsonError, readBson } from './bson.ts';

const read = (bytes: number[]) => readBson(new Uint8Array(bytes));

describe('readBson', () => {
	it('reads the fields of a save, pieces inside pieces', () => {
		const card = doc(named(0x10, 'CardID', int(100)), named(0x02, 'Nickname', string('Köchin')));
		const file = doc(
			named(0x02, 'SaveName', string('The Frozen Inn')),
			named(0x01, 'Gravity', double(0.5)),
			named(0x08, 'Locked', [1]),
			named(0x0a, 'Nothing', []),
			named(0x12, 'EpochTime', [1, 0, 0, 0, 0, 0, 0, 0]),
			named(0x04, 'ObjectStates', doc(named(0x03, '0', card), named(0x03, '1', card)))
		);
		const piece = { CardID: 100, Nickname: 'Köchin' };
		expect(read(file)).toEqual({
			SaveName: 'The Frozen Inn',
			Gravity: 0.5,
			Locked: true,
			Nothing: null,
			EpochTime: 1,
			ObjectStates: [piece, piece]
		});
	});

	it('gives no number for one JSON can’t hold', () => {
		expect(read(doc(named(0x01, 'x', double(NaN))))).toEqual({ x: null });
	});

	it('keeps a field called __proto__ as a field', () => {
		const file = read(doc(named(0x03, '__proto__', doc(named(0x08, 'bad', [1])))));
		expect(Object.keys(file)).toEqual(['__proto__']);
		expect((file as { bad?: boolean }).bad).toBeUndefined();
	});

	it('turns down a file cut short, one that lies about a length, and one nested without end', () => {
		const file = doc(named(0x02, 'SaveName', string('Inn')));
		for (let length = 0; length < file.length; length++)
			expect(() => read(file.slice(0, length))).toThrow(BsonError);
		expect(() => read([...int(4), 0])).toThrow(BsonError);
		expect(() => read(doc(named(0x02, 'a', [...int(-1), 0])))).toThrow(BsonError);
		expect(() => read(doc(named(0x05, 'a', [...int(2 ** 31 - 1), 0])))).toThrow(BsonError);
		expect(() => read(doc(named(0x7f, 'a', [])))).toThrow(BsonError);
		let deep = doc();
		for (let i = 0; i < 500; i++) deep = doc(named(0x03, 'a', deep));
		expect(() => read(deep)).toThrow(BsonError);
	});

	it('turns down a game from before Steam kept them this way', () => {
		const old = [0, 1, 0, 0, 0, 255, 255, 255, 255, 1, 0, 0, 0, 0, 0, 0, 0, 12, 2, 0, 0, 0];
		expect(() => read(old)).toThrow(BsonError);
	});

	it('reads back a whole game', () => {
		const game = {
			SaveName: 'Inn',
			ObjectStates: [{ Name: 'Deck', DeckIDs: [100, 101] }, { x: 0.5 }]
		};
		expect(readBson(writeBson(game))).toEqual(game);
	});
});
