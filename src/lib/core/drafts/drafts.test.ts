import { describe, expect, it } from 'vitest';
import { setAt } from '#lib/core/modes/builder.ts';
import { DraftCopy, DraftOrder, type Ordered } from './order.ts';
import {
	pathOf,
	placeOf,
	readPlace,
	readSteps,
	type Step,
	stepsBetween,
	withSteps
} from './steps.ts';

type File = Record<string, unknown> & { characters: { id: string; [field: string]: unknown }[] };

const file = (): File => ({
	name: 'Lantern Street',
	game: { day: { kind: 'vote', votes: 1 }, types: [{ name: 'Good' }, { name: 'Evil' }] },
	characters: ['ann', 'bob', 'cat', 'dee'].map((id) => ({ id, name: id, ability: 'None.' }))
});
const at = (index: number) => file().characters[index];

/** As it arrives at another device. */
const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('steps between two files', () => {
	const cases: [string, (f: File) => unknown, Step[]][] = [
		[
			'a field',
			(f) => setAt(f, ['game', 'day', 'votes'], 2),
			[{ do: 'set', to: ['game', 'day', 'votes'], value: 2 }]
		],
		[
			'an entry, by its id',
			(f) => setAt(f, ['characters', 1, 'ability'], 'New.'),
			[{ do: 'set', to: ['characters', { id: 'bob' }, 'ability'], value: 'New.' }]
		],
		[
			'an entry with no id, by its index',
			(f) => setAt(f, ['game', 'types', 1, 'name'], 'Bad'),
			[{ do: 'set', to: ['game', 'types', { at: 1 }, 'name'], value: 'Bad' }]
		],
		[
			'one taken out',
			(f) => ({ ...f, characters: f.characters.filter((c) => c.id !== 'bob') }),
			[{ do: 'set', to: ['characters', { id: 'bob' }] }]
		],
		[
			'one put in',
			(f) => ({ ...f, characters: f.characters.toSpliced(1, 0, { id: 'new' }) }),
			[{ do: 'add', to: ['characters'], value: { id: 'new' }, after: 'ann' }]
		],
		[
			'one moved',
			(f) => ({ ...f, characters: [at(3), at(0), at(1), at(2)] }),
			[{ do: 'move', to: ['characters'], id: 'dee' }]
		],
		[
			'one that gets another id',
			(f) => setAt(f, ['characters', 0, 'id'], 'anna'),
			[{ do: 'set', to: ['characters', { id: 'ann' }, 'id'], value: 'anna' }]
		],
		['a field taken out', (f) => setAt(f, ['name'], undefined), [{ do: 'set', to: ['name'] }]]
	];
	it.each(cases)('%s', (_, change, steps) => {
		const after = change(file());
		expect(stepsBetween(file(), after)).toEqual(steps);
		expect(withSteps(file(), readSteps(sent(steps))!)).toEqual(after);
	});

	it('change one line of a list of texts and leave the others', () => {
		const before = { text: ['One', 'Two'] };
		expect(stepsBetween(before, { text: ['One', 'Three'] })).toEqual([
			{ do: 'set', to: ['text', { at: 1 }], value: 'Three' }
		]);
	});

	it('leave out a field that is undefined, as JSON does', () => {
		expect(stepsBetween({ a: 1 }, { a: 1, b: undefined })).toEqual([]);
		expect(stepsBetween({ a: 1 }, { a: undefined })).toEqual([{ do: 'set', to: ['a'] }]);
	});

	it('do nothing where what they name is gone', () => {
		const gone: Step[] = [
			{ do: 'set', to: ['characters', { id: 'zed' }, 'name'], value: 'Zed' },
			{ do: 'set', to: ['characters', { id: 'zed' }] },
			{ do: 'move', to: ['characters'], id: 'zed' }
		];
		expect(withSteps(file(), gone)).toEqual(file());
	});
});

describe('steps from another device', () => {
	it.each([
		['no list', {}],
		['an unknown step', [{ do: 'run', to: ['name'] }]],
		['the whole file', [{ do: 'set', to: [], value: {} }]],
		['a place that is no place', [{ do: 'set', to: [7], value: 1 }]],
		['a prototype', [{ do: 'set', to: ['__proto__', 'x'], value: 1 }]],
		['an entry with no id', [{ do: 'add', to: ['characters'], value: { name: 'x' } }]]
	])('are refused with %s', (_, raw) => {
		expect(readSteps(raw)).toBeUndefined();
	});
});

it('a place follows its entry when another is put in before it', () => {
	const place = placeOf(file(), ['characters', 2, 'ability']);
	expect(readPlace(sent(place))).toEqual(['characters', { id: 'cat' }, 'ability']);
	const later = { ...file(), characters: [{ id: 'new' }, ...file().characters] };
	expect(pathOf(later, place)).toEqual(['characters', 3, 'ability']);
	expect(pathOf({ characters: [] }, place)).toBeUndefined();
});

describe('several devices on one file', () => {
	/** A server and its devices, with everything they send on its way until delivered. */
	class Table {
		readonly order = new DraftOrder(file());
		readonly copies = ['a', 'b', 'c'].map(() => new DraftCopy(file(), 0));
		readonly up = this.copies.map((): { n: number; steps: Step[] }[] => []);
		readonly down = this.copies.map((): Ordered[] => []);

		edit(who: number, change: (f: File) => unknown): void {
			const made = this.copies[who].edit(change(this.copies[who].file as File));
			if (made) this.up[who].push(sent(made));
		}
		arriveUp(who: number): void {
			const change = this.up[who].shift();
			if (!change) return;
			const { order } = this;
			const ordered = sent(order.take(String(who), change.n, order.aim(change.steps)));
			for (const line of this.down) line.push(ordered);
		}
		arriveDown(who: number): void {
			const change = this.down[who].shift();
			if (change) expect(this.copies[who].hear(change, change.by === String(who))).toBe(true);
		}
		settle(): unknown[] {
			this.up.forEach((line, who) => line.slice().forEach(() => this.arriveUp(who)));
			this.down.forEach((line, who) => line.slice().forEach(() => this.arriveDown(who)));
			return [this.order.file, ...this.copies.map((copy) => copy.file)];
		}
	}

	it('keep two changes to one character made at once', () => {
		const table = new Table();
		table.edit(0, (f) => setAt(f, ['characters', 0, 'name'], 'Anna'));
		table.edit(1, (f) => setAt(f, ['characters', 0, 'ability'], 'Learns 1.'));
		for (const f of table.settle()) {
			expect((f as File).characters[0]).toEqual({ id: 'ann', name: 'Anna', ability: 'Learns 1.' });
		}
	});

	it('find a character renamed while a change to it was on its way', () => {
		const table = new Table();
		table.edit(0, (f) => setAt(f, ['characters', 0, 'id'], 'anna'));
		table.edit(1, (f) => setAt(f, ['characters', 0, 'ability'], 'Learns 1.'));
		for (const f of table.settle()) {
			expect((f as File).characters[0]).toEqual({ id: 'anna', name: 'ann', ability: 'Learns 1.' });
		}
	});

	it('end alike whatever arrives when', () => {
		let seed = 7;
		const random = (below: number) => {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			return Math.floor((seed / 0x7fffffff) * below) % below;
		};
		const change = (n: number) => (f: File) => {
			const { characters } = f;
			const i = random(characters.length);
			switch (random(6)) {
				case 0:
					return { ...f, characters: characters.toSpliced(i, 0, { id: `new${n}` }) };
				case 1:
					return characters.length > 2 ? { ...f, characters: characters.toSpliced(i, 1) } : f;
				case 2:
					return {
						...f,
						characters: characters.toSpliced(i, 1).toSpliced(random(3), 0, characters[i])
					};
				case 3:
					return setAt(f, ['characters', i, 'id'], `id${n}`);
				case 4:
					return setAt(f, ['game', 'day', 'votes'], n);
				default:
					return setAt(f, ['characters', i, 'ability'], `Text ${n}`);
			}
		};
		for (let session = 0; session < 60; session++) {
			const table = new Table();
			for (let n = 0; n < 120; n++) {
				const who = random(3);
				if (random(3) === 0) table.edit(who, change(n));
				else if (random(2)) table.arriveUp(who);
				else table.arriveDown(who);
			}
			const [first, ...rest] = table.settle();
			for (const other of rest) expect(other).toEqual(first);
		}
	});

	it('send again what a server that stopped had not saved', () => {
		const table = new Table();
		table.edit(0, (f) => setAt(f, ['name'], 'Saved'));
		table.settle();
		const saved = { file: table.order.file, seq: table.order.seq };
		table.edit(0, (f) => setAt(f, ['characters', 0, 'name'], 'Lost'));
		table.settle();
		table.edit(0, (f) => setAt(f, ['characters', 1, 'name'], 'Offline'));
		const [mine] = table.copies;
		mine.restart(saved.file, saved.seq, 1);
		expect(mine.waiting.map((change) => change.n)).toEqual([2, 3]);
		expect((mine.file as File).characters.map((c) => c.name).slice(0, 2)).toEqual([
			'Lost',
			'Offline'
		]);
	});

	it('says when a change before this one never arrived', () => {
		const copy = new DraftCopy(file(), 4);
		expect(copy.hear({ seq: 6, by: 'x', n: 1, steps: [] }, false)).toBe(false);
	});
});
