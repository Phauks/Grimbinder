import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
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
	from: 'Clocktower',
	to: { id: 'wildheart-werewolf', name: 'Werewolf' },
	pairs: { washerwoman: 'seer', chef: 'villager', imp: 'werewolf' }
};

const script = [
	{ id: '_meta', name: 'Storm Front', author: 'Ana' },
	'washerwoman',
	'chef',
	'saint',
	'imp',
	{ id: 'lamplighter', name: 'Lamplighter', team: 'townsfolk', ability: 'You keep a lamp lit.' }
];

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
	await expect(item).toContainText('Clocktower to Werewolf');
	await expect(item.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await expect(item.getByTestId('converter-pairs')).toContainText('Seer');
	await item.getByRole('button', { name: 'Close' }).tap();

	const opened = await addFile(page, 'Storm Front', script);
	await (await itemAction(opened, 'Convert')).tap();
	const dialog = page.getByRole('dialog', { name: 'Convert Storm Front' });
	await expect(dialog.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await expect(dialog.getByTestId('convert-kept')).toContainText('Lamplighter');
	await expect(dialog.getByTestId('convert-left-out')).toContainText(/saint/i);
	await dialog.getByRole('button', { name: 'Convert', exact: true }).tap();
	await expect(dialog).toBeHidden();

	// The new script opens, for its own game; the one it came from is still in the list.
	const made = libraryItem(page, 'Storm Front (Werewolf)');
	await expect(made.getByTestId('type-counts')).toContainText('1 Werewolf');
	await expect(made).toContainText('Seer');
	await expect(made).toContainText('Lamplighter');
	await expect(made).not.toContainText('Washerwoman');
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
	const file = { ...converter, name };
	const published = await page.request.post('/api/workshop/publish', {
		headers: { Origin: new URL(page.url()).origin },
		data: {
			kind: 'converter',
			name,
			about: '',
			tags: [],
			notes: 'First version.',
			access: 'everyone',
			ai: [],
			needs: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		}
	});
	const { id } = (await published.json()) as { id?: string };
	expect(id).toBeTruthy();
	await page.goto(`/workshop/${id}`);
	await expect(page.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto('/library');
	await expect(
		page.getByTestId('library-table').getByRole('button', { name: new RegExp(`^${name}`) })
	).toBeVisible();
});
