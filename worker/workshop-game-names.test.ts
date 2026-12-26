import { describe, expect, it } from 'vitest';
import tavern from '../src/lib/core/testing/games/last-orders.game.json' with { type: 'json' };
import {
	WORKSHOP_GAME_NAMES_API,
	type WorkshopGameNamesList
} from '../src/lib/core/workshop/workshop-game-names.ts';
import { Device, signedIn } from './testing/client.ts';
import { published } from './testing/publish.ts';

const names = async () =>
	((await (await new Device().get(WORKSHOP_GAME_NAMES_API)).json()) as WorkshopGameNamesList).games;

/** A small game of Last Orders' first few characters. */
const file = { ...tavern, characters: tavern.characters.slice(0, 3), scripts: [] };

describe('the listed games’ character names', () => {
	it('are what anyone may read, from each game’s newest version', async () => {
		const author = await signedIn('names-author@example.com', 'NamesAuthor');
		const game = { kind: 'game', name: 'Small Orders', game: undefined, file };
		const { id } = await published(author, game);
		await published(author, { kind: 'script' });
		const listed = (await names()).filter((g) => g.item === id);
		expect(listed).toEqual([
			{
				item: id,
				game: file.id,
				name: 'Small Orders',
				characters: file.characters.map((c) => c.name)
			}
		]);

		const two = { ...file, characters: file.characters.slice(0, 2) };
		await published(author, { ...game, id, file: two, update: 'everyone' });
		expect((await names()).find((g) => g.item === id)?.characters).toHaveLength(2);
	});

	it('leave out a game only some people may open', async () => {
		const author = await signedIn('names-private@example.com', 'NamesPrivate');
		const { id } = await published(author, {
			kind: 'game',
			name: 'Kept Back',
			game: undefined,
			access: 'people',
			file
		});
		expect((await names()).map((g) => g.item)).not.toContain(id);
	});
});
