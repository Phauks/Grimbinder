import { describe, expect, it } from 'vitest';
import { bodyOf, docIdOf, itemOf, store, type StoreItem } from './synced-stores.svelte.ts';

const stores = {
	word: store<{ id: string; text: string }>({
		key: 'words',
		id: (w) => w.id,
		read: () => [],
		toBody: (w) => ({ format: 1, word: w }),
		fromBody: (raw) => (raw as { word?: { id: string; text: string } }).word,
		show: () => {}
	}),
	choice: store<string>({
		key: 'choice',
		read: () => [],
		fromBody: (raw) => (typeof raw === 'string' ? raw : undefined),
		show: () => {}
	})
};

const word: StoreItem = { store: 'word', item: { id: 'w1', text: 'hi' } };

describe('several stores synced as one kind', () => {
	it('names each document by its store and the item', () => {
		expect(docIdOf(stores, word)).toBe('word-w1');
		expect(docIdOf(stores, { store: 'choice', item: 'on' })).toBe('choice');
		expect(docIdOf(stores, { store: 'word', item: { id: 'a b', text: '' } })).toMatch(
			/^word-h-[\w-]+$/
		);
	});

	it('reads an item back as its store does', () => {
		expect(itemOf(stores, JSON.parse(JSON.stringify(bodyOf(stores, word))))).toEqual(word);
		expect(itemOf(stores, { store: 'choice', item: 'on' })).toEqual({
			store: 'choice',
			item: 'on'
		});
	});

	it('leaves alone what this build has no store for or can’t read', () => {
		expect(itemOf(stores, { store: 'later', item: 1 })).toBeNull();
		expect(itemOf(stores, { store: 'toString', item: 1 })).toBeNull();
		expect(itemOf(stores, { store: 'choice', item: 7 })).toBeNull();
		expect(itemOf(stores, 'nothing')).toBeNull();
	});
});
