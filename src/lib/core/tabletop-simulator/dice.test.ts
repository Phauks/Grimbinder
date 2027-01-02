import { describe, expect, it } from 'vitest';
import { upWords } from '../open-table/live-parts.ts';
import { pictureCopies, withPictures } from '../open-table/table-pictures.ts';
import { layTable } from './to-table.ts';
import type { Json } from './save-json.ts';

const lying = (rotX: number, rotZ: number, more: Json = {}) => ({
	Transform: { posX: 0, posY: 1, posZ: 0, rotX, rotY: 77, rotZ, scaleX: 1, scaleZ: 1, ...more }
});
const first = (object: Json) => layTable({ ObjectStates: [object] }, 'A table').pieces[0];
/** As a real file writes them, its numbers as words. */
const sides = (...values: string[]) => ({
	RotationValues: values.map((Value, i) => ({
		Value,
		Rotation: [
			{ x: -90, y: 0, z: 0 },
			{ x: 0, y: 0, z: 0 },
			{ x: 0, y: 0, z: -90 },
			{ x: 0, y: 0, z: 90 },
			{ x: 0, y: 0, z: -180 },
			{ x: 90, y: 0, z: 0 }
		][i]
	}))
});

describe('dice, counters and clocks of a Tabletop Simulator table', () => {
	it('show the side a die lies on, however it is turned on the table', () => {
		expect(first({ Name: 'Die_6', ...lying(271, 2) })).toMatchObject({
			shape: 'die',
			turn: 0,
			die: { sides: 6, up: 0 }
		});
		expect(first({ Name: 'Die_6', ...lying(0, 181) }).die).toEqual({ sides: 6, up: 4 });
		// The one with round corners was modelled another way up.
		expect(first({ Name: 'Die_6_Rounded', ...lying(0, 0) }).die?.up).toBe(0);
		expect(first({ Name: 'Die_20', ...lying(11, 198) }).die).toEqual({ sides: 20, up: 19 });
	});

	it("keep what a maker's own die has on its sides, and its picture of each", () => {
		const layout = layTable(
			{
				ObjectStates: [
					{
						Name: 'Custom_Dice',
						CustomImage: { ImageURL: 'https://x.test/die.png', CustomDice: { Type: 1 } },
						...sides('1', '2', '3', 'Claw', 'Heal', '#hidden'),
						...lying(0, 90)
					}
				]
			},
			'A table'
		);
		const { die } = layout.pieces[0];
		expect(die?.up).toBe(3);
		expect(die?.faces?.map(({ words }) => words)).toEqual([
			...[undefined, undefined, undefined, 'Claw', 'Heal', undefined]
		]);
		expect(die?.faces?.map(({ picture }) => picture?.square?.at)).toEqual([6, 3, 7, 4, 5, 8]);
		const over = die?.faces?.map(({ picture }) => !!picture?.over);
		expect(over).toEqual([true, false, false, false, false, true]);
		// Its picture is cut as a sheet of cards is, so the check can make the sides out.
		const copies = pictureCopies(layout.pieces).sort((a, b) => a.part!.row - b.part!.row);
		expect(copies.map(({ part }) => part && [part.row, part.down])).toEqual([
			[0, 2],
			[2, 1]
		]);
		const pictures = new Map([[copies[0].key, { file: 'a'.repeat(64), ratio: 1 }]]);
		const [there] = withPictures(layout.pieces, pictures);
		expect(there.die?.faces?.[3]).toEqual({
			words: 'Claw',
			picture: { file: 'a'.repeat(64), square: { columns: 3, rows: 2, at: 4 } }
		});
		expect(there.die?.faces?.[0]).toEqual({});
		const lower = new Map([[copies[1].key, { file: 'b'.repeat(64), ratio: 1 }]]);
		expect(withPictures(layout.pieces, lower)[0].die?.faces?.[0].picture).toEqual({
			file: 'b'.repeat(64),
			square: { columns: 3, rows: 1, at: 0 },
			over: true
		});
	});

	it('keep numbers of their own, such as two sides with a 1', () => {
		const { die } = first({
			Name: 'Die_6',
			...sides('1', '1', '2', '2', '3', '3'),
			...lying(0, 0)
		});
		expect(die?.faces?.map(({ words }) => words)).toEqual([undefined, '1', '2', '2', '3', '3']);
		expect(upWords(die!)).toBe('1');
	});

	it('are found among models a maker brought, and in bags', () => {
		const model = { Name: 'Custom_Model', CustomMesh: { TypeIndex: 2 }, ...lying(0, 0) };
		expect(first({ ...model, ...sides('1', '2', '3', '4', '5', '6') }).die?.up).toBe(1);
		const bag = first({ Name: 'Bag', ContainedObjects: [{ Name: 'Die_8' }], ...lying(0, 0) });
		expect(bag.inside).toMatchObject([{ shape: 'die', die: { sides: 8 } }]);
	});

	it('keep a locked counter with its number, and a clock with its time, stopped', () => {
		const counter = { Name: 'Counter', Locked: true, Counter: { value: -3 }, ...lying(0, 0) };
		expect(first(counter)).toMatchObject({ shape: 'counter', counter: -3, locked: true });
		const clock = (Clock: Json) => first({ Name: 'Digital_Clock', Clock, ...lying(90, 0) }).clock;
		expect(clock({ ClockState: 1, SecondsPassed: 300, Paused: false })).toEqual({
			mode: 'down',
			durationMs: 300_000,
			elapsedMs: 0
		});
		expect(clock({ Mode: 2, SecondsPassed: 15 })).toMatchObject({ mode: 'up', elapsedMs: 15_000 });
		expect(clock({ ClockState: 0 })).toMatchObject({ mode: 'time' });
	});
});
