import { describe, expect, it } from 'vitest';
import { entryWith, idFollows, idFor, waitsForName } from './entry-ids.ts';

describe('ids that write themselves', () => {
	it('follow a name until one is typed by hand', () => {
		expect(idFollows('', 'Quiet Nights')).toBe(true);
		expect(idFollows('quiet-nights', 'Quiet Nights')).toBe(true);
		expect(idFollows('quiet-nights-2', 'Quiet Nights')).toBe(true);
		expect(idFollows('hush', 'Quiet Nights')).toBe(false);
		expect(idFor('Quiet Nights', ['quiet-nights'])).toBe('quiet-nights-2');
		expect(idFor(' ', [])).toBe('');
	});

	it('give a new side its id from its name', () => {
		const alignments = [{ id: 'good', name: 'Good' }, {}];
		const next = entryWith({ game: { alignments } }, 'alignments', alignments, 1, { name: 'Good' });
		expect(next).toEqual({ id: 'good-2', name: 'Good' });
	});

	it('stay as they are once something goes by them', () => {
		const alignments = [{ id: 'wolves', name: 'Wolves' }];
		const change = { id: 'wolves', name: 'The pack' };
		const types = [{ id: 'wolf', alignment: 'wolves' }];
		expect(entryWith({ game: { alignments } }, 'alignments', alignments, 0, change).id).toBe(
			'the-pack'
		);
		expect(entryWith({ game: { alignments, types } }, 'alignments', alignments, 0, change).id).toBe(
			'wolves'
		);
	});

	it('are not a problem of their own while the name is missing', () => {
		const file = { id: '', name: '', game: { types: [{ one: '' }, { one: 'Wolf' }] } };
		expect(waitsForName(file, 'id')).toBe(true);
		expect(waitsForName({ ...file, name: 'Quiet Nights' }, 'id')).toBe(false);
		expect(waitsForName(file, 'game.types[0].id')).toBe(true);
		expect(waitsForName(file, 'game.types[1].id')).toBe(false);
		expect(waitsForName(file, 'game.day.id')).toBe(false);
	});
});
