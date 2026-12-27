import { describe, expect, it } from 'vitest';
import { jsonDiff, type DiffCell, type DiffRow } from './json-diff.ts';

const text = (cell?: DiffCell) => cell?.pieces.map((p) => p.text).join('');
const marked = (cell?: DiffCell) => cell?.pieces.filter((p) => p.changed).map((p) => p.text);
const changes = (rows: DiffRow[]) => rows.filter((r) => r.kind === 'change');
const parts = (rows: DiffRow[]) => rows.flatMap((r) => (r.kind === 'part' ? [r.part] : []));

const barkeep = { id: 'barkeep', name: 'Barkeep', ability: 'Each night, choose two players.' };
const file = { name: 'Saloon', characters: [barkeep] };

describe('comparing two versions of a file', () => {
	it('marks the words that changed, under the name of what they belong to', () => {
		const next = {
			...file,
			characters: [{ ...barkeep, ability: 'Each night, choose one player.' }]
		};
		const diff = jsonDiff(file, next);
		expect(diff).toMatchObject({ changed: 1, added: 0, removed: 0 });
		const [row] = changes(diff.rows);
		expect(marked(row.before)?.join('')).toContain('two');
		expect(marked(row.after)?.join('')).toContain('one');
		expect(parts(diff.rows)).toEqual([{ group: 'characters', name: 'Barkeep' }]);
	});

	it('shows something added as added, not the comma before it', () => {
		const next = { ...file, characters: [barkeep, { id: 'drover', name: 'Drover' }] };
		const diff = jsonDiff(file, next);
		expect(diff.changed).toBe(0);
		expect(diff.removed).toBe(0);
		expect(changes(diff.rows).map((r) => text(r.after)?.trim())).toEqual([
			'{ "id": "drover", "name": "Drover" }'
		]);
		expect(parts(diff.rows)).toEqual([{ group: 'characters', name: 'Drover' }]);
	});

	it('names a part inside a game file’s game, by what it is called', () => {
		const types = (most: number) => ({
			game: { types: [{ id: 'partner', one: 'Old Partner', most, many: 'x'.repeat(60) }] }
		});
		expect(parts(jsonDiff(types(2), types(3)).rows)).toEqual([
			{ group: 'types', name: 'Old Partner' }
		]);
	});

	it('keeps a few lines round each change and counts the rest', () => {
		const list = (last: number) => ({
			values: [...Array.from({ length: 40 }, (_, i) => `line ${i}`), last]
		});
		const rows = jsonDiff(list(1), list(2), 2).rows;
		expect(rows[0]).toMatchObject({ kind: 'gap' });
		expect(rows.filter((r) => r.kind === 'same')).toHaveLength(4);
		expect(jsonDiff(list(1), list(2)).rows.some((r) => r.kind === 'gap')).toBe(false);
	});

	it('cuts a picture short without calling two pictures the same', () => {
		const picture = (end: string) => ({
			pictures: [`data:image/png;base64,${'A'.repeat(200)}${end}`]
		});
		const [row] = changes(jsonDiff(picture('one='), picture('two=')).rows);
		expect(text(row.after)!.length).toBeLessThan(80);
		expect(row.before?.pictures).toEqual(picture('one=').pictures);
		expect(row.after?.pictures).toEqual(picture('two=').pictures);
	});

	it('lays a long text of several lines out line by line', () => {
		const code = (colour: string) => ({
			code: `void main() {\n  // ${'a'.repeat(80)}\n  ${colour};\n}`
		});
		const diff = jsonDiff(code('red'), code('blue'));
		expect(diff).toMatchObject({ changed: 1, added: 0, removed: 0 });
	});

	it('finds nothing in two files that are the same', () => {
		expect(jsonDiff(file, structuredClone(file))).toMatchObject({
			changed: 0,
			added: 0,
			removed: 0
		});
	});
});
