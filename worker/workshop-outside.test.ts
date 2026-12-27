import { describe, expect, it } from 'vitest';
import {
	WORKSHOP_OUTSIDE_API,
	type WorkshopOutside
} from '../src/lib/core/workshop/workshop-outside.ts';
import { Device, signedIn } from './testing/client.ts';
import { published } from './testing/publish.ts';

const outside = async () =>
	(await (await new Device().get(WORKSHOP_OUTSIDE_API)).json()) as WorkshopOutside;

const converter = (fromId: string, from: string) => ({
	kind: 'converter',
	format: 1,
	id: `from-${fromId}`,
	name: `From ${from}`,
	from,
	fromId,
	to: { id: 'wildheart-last-orders', name: 'Last Orders' },
	pairs: { cook: 'barkeep' }
});

const connector = {
	id: 'connector-names',
	name: 'Named Scripts',
	reads: 'scripts',
	url: 'https://names.example.org/list.json',
	fields: { id: 'slug', page: 'https://names.example.org/s/{slug}' },
	open: 'https://names.example.org/s/{id}/script.json'
};

describe('other makers’ games and script sites', () => {
	it('are named by the listed converters and connectors, newest version first', async () => {
		const author = await signedIn('outside-author@example.com', 'OutsideAuthor');
		const converts = {
			kind: 'converter',
			name: 'From Old',
			game: 'old-game',
			file: converter('old-game', 'Old Game')
		};
		await published(author, converts);
		const site = { kind: 'connector', name: 'Named', game: 'old-game', file: connector };
		const { id } = await published(author, site);
		const listed = await outside();
		expect(listed.games).toContainEqual({ id: 'old-game', name: 'Old Game' });
		expect(listed.sites.find((s) => s.item === id)).toMatchObject({
			name: 'Named Scripts',
			open: connector.open
		});

		const file = { ...connector, formerly: 'old.example.org' };
		await published(author, { ...site, id, file, update: 'everyone' });
		expect((await outside()).sites.find((s) => s.item === id)?.formerly).toBe('old.example.org');
	});

	it('leave out private items, and never rename a game the Workshop has', async () => {
		const author = await signedIn('outside-private@example.com', 'OutsidePrivate');
		const { id } = await published(author, {
			kind: 'connector',
			name: 'Kept Back',
			game: 'old-game',
			access: 'people',
			file: connector
		});
		await published(author, {
			kind: 'converter',
			name: 'Renamer',
			game: 'wildheart-last-orders',
			file: converter('wildheart-last-orders', 'Someone Else’s')
		});
		const listed = await outside();
		expect(listed.sites.map((s) => s.item)).not.toContain(id);
		expect(listed.games.map((g) => g.id)).not.toContain('wildheart-last-orders');
	});
});
