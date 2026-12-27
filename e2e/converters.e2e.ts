import { expect, test, type Page } from '@playwright/test';
import { addGameFiles, WEREWOLF_FILE } from './game-files.ts';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { signedIn } from './friends.ts';
import { itemAction, libraryItem } from './library-actions.ts';

// Trevor, 2026-12-24: "We will need a workshop item that allows converting Botc scripts to our
// botc replacement". What becomes of each character is converters.test.ts's; this is the flow.

const converter = {
	kind: 'converter',
	format: 1,
	id: 'village',
	name: 'Village converter',
	from: 'Last Orders',
	fromId: 'wildheart-last-orders',
	to: { id: 'wildheart-werewolf', name: 'Werewolf' },
	pairs: { barkeep: 'seer', cardcounter: 'villager', outlaw: 'werewolf' }
};

const script = [
	{ id: '_meta', name: 'Storm Front', author: 'Ana' },
	'barkeep',
	'cardcounter',
	'folkhero',
	'outlaw',
	{ id: 'lamplighter', name: 'Lamplighter', team: 'townsfolk', ability: 'You keep a lamp lit.' }
];

/** A script of a game this app doesn't have, and the converter that knows its characters. */
const elsewhere = [script[0], 'lampmaker', 'ferryman', 'hearthkeeper', 'nightcrawler', script[5]];
const fromElsewhere = {
	...converter,
	id: 'old-town',
	name: 'Old Town converter',
	from: 'Old Town',
	fromId: 'old-town',
	pairs: { lampmaker: 'seer', ferryman: 'villager', nightcrawler: 'werewolf' }
};

/** The saved script `name` as one of a game that has since left this device. */
const leaveItsGame = (page: Page, name: string, json: unknown[]) =>
	page.evaluate(
		async ([name, json]) => {
			const at = (await indexedDB.databases()).find((db) => db.name?.includes('scripts'))!.name!;
			const done = <T>(ask: IDBRequest<T>) =>
				new Promise<T>((resolve, reject) => {
					ask.onsuccess = () => resolve(ask.result);
					ask.onerror = () => reject(ask.error!);
				});
			const db = await done(indexedDB.open(at));
			const store = db.transaction('scripts', 'readwrite').objectStore('scripts');
			const saved = (await done(store.getAll())) as { name: string }[];
			await done(store.put({ ...saved.find((s) => s.name === name)!, json }));
			db.close();
		},
		[name, json] as const
	);

async function addFile(page: Page, name: string, file: unknown) {
	await page.getByLabel('Script file').setInputFiles({
		name: 'item.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file))
	});
	const opened = libraryItem(page, name);
	await expect(opened).toBeVisible();
	return opened;
}

test('a converter from the Library makes a script into the same one for another game', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/library');
	const item = await addFile(page, 'Village converter', converter);
	await expect(item).toContainText('Last Orders and Werewolf');
	await expect(item.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await expect(item.getByTestId('converter-pairs')).toContainText('Seer');
	await item.getByRole('button', { name: 'Close' }).tap();

	const opened = await addFile(page, 'Storm Front', script);
	await (await itemAction(opened, 'Convert')).tap();
	const dialog = page.getByRole('dialog', { name: 'Convert Storm Front' });
	await expect(dialog.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await expect(dialog.getByTestId('convert-kept')).toContainText('Lamplighter');
	await expect(dialog.getByTestId('convert-kept')).toContainText('Folk Hero');
	await dialog.getByRole('button', { name: 'Convert', exact: true }).tap();
	await expect(dialog).toBeHidden();

	// The new script opens, for its own game; the one it came from is still in the list.
	const made = libraryItem(page, 'Storm Front (Werewolf)');
	await expect(made.getByTestId('type-counts')).toContainText('1 Werewolf');
	await expect(made).toContainText('Seer');
	await expect(made).toContainText('Lamplighter');
	await expect(made).not.toContainText('Barkeep');
	await made.getByRole('button', { name: 'Close' }).tap();
	await expect(
		page.getByTestId('library-table').getByRole('button', { name: /^Storm Front/ })
	).toHaveCount(2);

	// Play opens New game on the game the script was made for, not on the app's main one.
	await page
		.getByTestId('library-table')
		.getByRole('button', { name: /^Storm Front \(Werewolf\)/ })
		.tap();
	await made.getByRole('button', { name: 'Play', exact: true }).tap();
	await expect(page).toHaveURL(/\/new$/);
	await expect(page.getByTestId('new-game-game')).toContainText('Werewolf');
});

// Trevor, 2026-12-25: "Converters should allow you to click into both character types, and allow
// for two way conversion back and forth".
test('the same converter turns a script back, and every character in the window opens', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/library');
	const item = await addFile(page, 'Village converter', converter);
	await item.getByRole('button', { name: 'Close' }).tap();
	const theirs = [
		{ id: '_meta', name: 'Full moon', ruleset: 'wildheart-werewolf' },
		{ id: 'seer', name: 'Seer', team: 'villager', ability: 'Each night, check a player.' },
		{ id: 'werewolf', name: 'Werewolf', team: 'werewolf', ability: 'Each night, eat a player.' },
		script[5]
	];
	const opened = await addFile(page, 'Full moon', theirs);
	await (await itemAction(opened, 'Convert')).tap();
	const dialog = page.getByRole('dialog', { name: 'Convert Full moon' });
	const pairs = dialog.getByTestId('converter-pairs').getByRole('listitem');
	await expect(pairs).toHaveCount(2);
	for (const name of ['Seer', 'Barkeep']) {
		await pairs.first().getByRole('button', { name }).tap();
		const details = page.getByRole('dialog', { name, exact: true });
		await expect(details.getByTestId('own-summary')).toContainText(name);
		await details.getByRole('button', { name: 'Close' }).tap();
		await expect(details).toBeHidden();
	}
	await expect(
		dialog.getByTestId('convert-kept').getByRole('button', { name: 'Lamplighter' })
	).toBeVisible();
	await dialog.getByRole('button', { name: 'Convert', exact: true }).tap();
	const made = libraryItem(page, 'Full moon (Last Orders)');
	await expect(made.getByTestId('type-counts')).toContainText('1 Beast');
	await expect(made).toContainText('Barkeep');
	await expect(made).toContainText('Lamplighter');
});

// Trevor, 2026-12-27: official Clocktower characters leave the app, and its scripts can still come in.
test('a script of a game that isn’t here offers to convert, new or already in the Library', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/library');
	await addFile(page, 'Storm Front', script);
	await leaveItsGame(page, 'Storm Front', elsewhere);
	await page.reload();

	// Kept in the Library, by its own details: nothing here can play it.
	const list = page.getByTestId('library-table');
	await list.getByRole('button', { name: /^Storm Front/ }).tap();
	const kept = libraryItem(page, 'Storm Front');
	await expect(kept).toContainText('Ana');
	await expect(kept.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
	await kept.getByRole('button', { name: 'Close' }).tap();

	// Imported again, it asks for a converter, and one from the Workshop can be added there.
	const again = elsewhere.with(0, { id: '_meta', name: 'Still Water', author: 'Ana' });
	const bring = () =>
		page.getByLabel('Script file').setInputFiles({
			name: 'script.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(again))
		});
	await bring();
	const check = page.getByRole('dialog', { name: 'Script check' });
	await expect(check).toContainText('None of your games has this script’s characters.');
	await expect(check.getByTestId('converter-offers')).toBeVisible();
	await expect(check.getByRole('button', { name: 'Convert', exact: true })).toBeDisabled();
	await check.getByRole('button', { name: 'Cancel' }).tap();

	// With one in the Library it converts straight away, and what it became is saved.
	const item = await addFile(page, 'Old Town converter', fromElsewhere);
	await item.getByRole('button', { name: 'Close' }).tap();
	await bring();
	await check.getByRole('button', { name: 'Convert', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Convert Still Water' });
	await expect(dialog.getByTestId('convert-left-out')).toContainText('hearthkeeper');
	await expect(dialog.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await dialog.getByRole('button', { name: 'Convert', exact: true }).tap();
	const made = libraryItem(page, 'Still Water (Werewolf)');
	await expect(made.getByTestId('type-counts')).toContainText('1 Werewolf');
	await made.getByRole('button', { name: 'Close' }).tap();

	// The one already there has Convert in Play's place.
	await list.getByRole('button', { name: /^Storm Front/ }).tap();
	await kept.getByRole('button', { name: 'Convert', exact: true }).tap();
	await expect(page.getByRole('dialog', { name: 'Convert Storm Front' })).toBeVisible();
});

test('a script’s Convert waits for the game it converts to', async ({ page }) => {
	await page.goto('/library');
	const item = await addFile(page, 'Village converter', converter);
	await item.getByRole('button', { name: 'Close' }).tap();
	const opened = await addFile(page, 'Storm Front', script);
	await (await itemAction(opened, 'Convert')).tap();
	const dialog = page.getByRole('dialog', { name: 'Convert Storm Front' });
	await expect(dialog).toContainText('Add Werewolf to your Library first');
	await expect(dialog.getByRole('button', { name: 'Convert', exact: true })).toBeDisabled();
});

test('a converter’s Workshop page lists its characters, and Download puts it in the Library', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'swapper');
	const name = `Qv${Date.now().toString(36)} converter`;
	const publish = async (kind: string, itemName: string, file: unknown, needs: string[]) => {
		const published = await page.request.post('/api/workshop/publish', {
			headers: { Origin: new URL(page.url()).origin },
			data: {
				kind,
				name: itemName,
				about: '',
				tags: [],
				notes: 'First version.',
				access: 'everyone',
				ai: [],
				needs,
				file,
				checksum: await workshopChecksum(file, undefined)
			}
		});
		const { id } = (await published.json()) as { id?: string };
		expect(id).toBeTruthy();
		return id!;
	};
	const game = await publish('game', `${name} game`, WEREWOLF_FILE, []);
	const id = await publish('converter', name, { ...converter, name }, [game]);
	await page.goto(`/workshop/${id}`);
	const pairs = page.getByTestId('converter-pairs').getByRole('listitem');
	await expect(pairs).toHaveCount(3);
	// Both sides open, though the game isn't in the Library, each in its own game's words.
	for (const [character, type] of [
		['Seer', 'Villager'],
		['Barkeep', 'Citizen']
	]) {
		await pairs.first().getByRole('button', { name: character }).tap();
		const details = page.getByRole('dialog', { name: character, exact: true });
		await expect(details.getByTestId('own-summary')).toContainText(`${type} ·`);
		await details.getByRole('button', { name: 'Close' }).tap();
		await expect(details).toBeHidden();
	}
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto('/library');
	await expect(
		page.getByTestId('library-table').getByRole('button', { name: new RegExp(`^${name}`) })
	).toBeVisible();
});
