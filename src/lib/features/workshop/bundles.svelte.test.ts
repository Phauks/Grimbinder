import { beforeEach, describe, expect, it } from 'vitest';
import { bundleFile, bundleJson } from '#lib/features/library/bundle-items.ts';
import { bundles, parseBundle } from './bundles.svelte.ts';

const game = { id: 'tbrf4zjv98', kind: 'game', name: 'Crooked Council' } as const;
const link = 'https://example.com/script/1';

describe('notes on what a collection holds (Trevor, 2026-12-25)', () => {
	let id = '';
	beforeEach(() => {
		bundles.show([]);
		id = bundles.create('Game night', game);
		bundles.add({ ...bundles.get(id)!, scripts: [{ name: 'Long night', link }] });
	});
	const mine = { text: 'Sam found it slow.', onlyYou: true };

	it('a public one is in the file, for everyone', () => {
		bundles.setNote(id, game.id, { text: ' Start here. ', onlyYou: false });
		bundles.setNote(id, link, { text: 'Then this.', onlyYou: false });
		expect(bundleFile(bundles.get(id)!)).toMatchObject({
			items: [{ ...game, note: 'Start here.' }],
			scripts: [{ link, note: 'Then this.' }]
		});
		expect(bundles.note(id, link)).toEqual({ text: 'Then this.', onlyYou: false });
	});

	it('a private one is never in the file that is published or downloaded', () => {
		bundles.setNote(id, game.id, { text: 'Start here.', onlyYou: false });
		bundles.setNote(id, game.id, mine);
		bundles.setNote(id, link, mine);
		expect(bundles.note(id, game.id)).toEqual(mine);
		const bundle = bundles.get(id)!;
		for (const sent of [bundleFile(bundle), bundleJson(bundle)]) {
			expect(JSON.stringify(sent)).not.toMatch(/note|Sam|Start/i);
		}
		// This device and the account's other devices keep it.
		expect(parseBundle(JSON.parse(JSON.stringify(bundle)))).toEqual(bundle);
	});

	it('goes when it is emptied, or with its item', () => {
		bundles.setNote(id, game.id, mine);
		bundles.setNote(id, link, mine);
		bundles.setNote(id, link, { text: '  ', onlyYou: true });
		expect(bundles.note(id, link)).toBeUndefined();
		bundles.toggle(id, game);
		expect(bundles.get(id)).not.toHaveProperty('privateNotes');
		bundles.toggle(id, game);
		expect(bundles.note(id, game.id)).toBeUndefined();
	});

	it('stays when its own file is added again', () => {
		bundles.setNote(id, game.id, mine);
		bundles.add(bundleFile(bundles.get(id)!));
		expect(bundles.note(id, game.id)).toEqual(mine);
	});

	it("a subscribed collection's are its author's", () => {
		const theirs = bundles.subscribe('abcdefgh23', { id: 'x', name: 'Theirs', items: [game] });
		bundles.setNote(theirs, game.id, mine);
		expect(bundles.note(theirs, game.id)).toBeUndefined();
	});
});
