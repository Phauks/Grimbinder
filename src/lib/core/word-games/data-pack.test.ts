import { describe, expect, it } from 'vitest';
import { draftOf, idOf, packOf, questionIn } from './data-pack-edit.ts';
import { readDataPack, type DataPack } from './data-pack.ts';
import { parseBluffSetup } from './bluff-party.ts';
import { readSource } from './party-setup.ts';
import { sourceName, sourceWords } from './table.ts';

const pack: DataPack = {
	kind: 'data-pack',
	format: 1,
	id: 'harbour',
	name: 'Harbour words',
	words: [{ id: 'boats', name: 'Boats', words: ['Canoe', 'Ferry'] }],
	questions: [
		{
			id: 'sea',
			name: 'The sea',
			questions: [{ question: 'What is the left side of a ship called?', answer: 'Port' }]
		}
	]
};

describe('readDataPack', () => {
	it('reads a pack as it is', () => {
		expect(readDataPack(pack)).toEqual({ ok: true, pack });
	});

	it('refuses a pack with nothing in it', () => {
		expect(readDataPack({ ...pack, words: [], questions: undefined })).toMatchObject({
			problem: 'empty'
		});
	});

	it('says which list is wrong', () => {
		const bad = { ...pack, words: [{ id: 'boats', name: 'Boats', words: [] }] };
		expect(readDataPack(bad)).toMatchObject({ problem: 'bad-list', where: 'words[0]' });
	});

	it('refuses two lists with one id', () => {
		const twice = { ...pack, words: [...pack.words!, ...pack.words!] };
		expect(readDataPack(twice)).toMatchObject({ problem: 'bad-list' });
	});
});

describe('the editor', () => {
	it('gives back the pack it was given', () => {
		expect(readDataPack(packOf(draftOf(pack), pack, 'new'))).toEqual({ ok: true, pack });
	});

	it('names a list by its name, so it adds to one of the same name', () => {
		expect(idOf('Video Games', 'x')).toBe('video-games');
		expect(idOf('日本', 'list-1')).toBe('list-1');
	});

	it('parts a line at its last question mark', () => {
		expect(questionIn('Who asked “why?” first? Ann')).toEqual({
			question: 'Who asked “why?” first?',
			answer: 'Ann'
		});
		expect(questionIn('No question mark')).toBeUndefined();
		expect(questionIn('No answer?')).toBeUndefined();
	});
});

describe('a setup that carries a list', () => {
	const carried = { name: 'Boats', words: ['Canoe'] };

	it('draws from it', () => {
		expect(sourceWords('boats', [], carried)).toEqual(['Canoe']);
		expect(sourceName('boats', carried)).toBe('Boats');
		expect(sourceWords('boats', [])).toBeUndefined();
	});

	it('is read off a device only when it is a list', () => {
		expect(readSource({ list: 'boats', pack: carried })?.pack).toEqual(carried);
		expect(readSource({ list: 'boats', pack: { name: 'Boats', words: [1] } })).toBeNull();
	});

	it('brings its questions to a room', () => {
		const rules = { setup: { min: 3, max: 8 }, turns: { most: 3 } };
		const setup = { turns: 1, kind: 'sea', packs: pack.questions };
		expect(parseBluffSetup(rules as never, setup, 4)).toEqual(setup);
		expect(parseBluffSetup(rules as never, { ...setup, packs: [{}] }, 4)).toBeNull();
	});
});
