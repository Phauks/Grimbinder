import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { WEREWOLF_FILE, addGameFiles } from './game-files.ts';
import { itemAction, libraryItem, libraryTable } from './library-actions.ts';

// A game's cards, tokens and rules as files to print (plan M258; Trevor, 2027-01-01: "making it
// easy to export a game to something like the Game Crafter").

/** Werewolf as its own maker has it: in the Library, and not from the Workshop. */
async function openExport(page: Page): Promise<Locator> {
	await page.addInitScript(
		(game) => localStorage.setItem('grim-games:custom-games:v1', JSON.stringify([game])),
		WEREWOLF_FILE
	);
	return opened(page);
}

async function opened(page: Page): Promise<Locator> {
	await page.goto('/library');
	await libraryTable(page)
		.getByRole('button', { name: /^Werewolf/ })
		.tap();
	await (await itemAction(libraryItem(page, 'Werewolf'), 'Print or export')).tap();
	return page.getByRole('dialog', { name: 'Print or export Werewolf' });
}

async function choose(page: Page, dialog: Locator, label: string, option: string): Promise<void> {
	await dialog.getByRole('combobox', { name: label }).tap();
	await page.getByRole('option', { name: option }).tap();
}

async function downloaded(page: Page, dialog: Locator): Promise<{ name: string; file: Buffer }> {
	const saving = page.waitForEvent('download');
	await dialog.getByRole('button', { name: 'Download', exact: true }).tap();
	await expect(dialog.getByTestId('print-export-status')).toContainText('Drawing');
	const download = await saving;
	return { name: download.suggestedFilename(), file: await readFile(await download.path()) };
}

/** Each file of a zip that keeps them as they are, by its name. */
function unzipped(zip: Buffer): Map<string, Buffer> {
	const files = new Map<string, Buffer>();
	for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
		const size = zip.readUInt32LE(at + 18);
		const from = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
		files.set(
			zip.toString('utf8', at + 30, at + 30 + zip.readUInt16LE(at + 26)),
			zip.subarray(from, (at = from + size))
		);
	}
	return files;
}

/** A PNG's width and height, from its first chunk. */
const pixels = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test('a game downloads as cards and tokens of the size The Game Crafter takes', async ({
	page
}) => {
	const dialog = await openExport(page);
	await expect(dialog.getByRole('radio', { name: 'The Game Crafter' })).toBeChecked();
	await expect(dialog.getByRole('combobox', { name: 'Paper' })).toBeDisabled();
	const { name, file } = await downloaded(page, dialog);
	expect(name).toBe('werewolf.zip');
	const files = unzipped(file);
	const names = [...files.keys()];

	expect(pixels(files.get('Cards/Seer[face,1].png')!)).toEqual([825, 1125]);
	expect(pixels(files.get('Card back.png')!)).toEqual([825, 1125]);
	// One file for all the Villagers, with how many in its name.
	expect(names.filter((n) => /^Cards\/Villager\[face,\d+\]\.png$/.test(n))).toHaveLength(1);
	const token = names.find((n) => n.startsWith('Tokens/'))!;
	expect(token).toMatch(/\[all,\d+\]\.png$/);
	expect(pixels(files.get(token)!)).toEqual([375, 375]);
	expect(files.get('Rules.pdf')!.toString('latin1', 0, 5)).toBe('%PDF-');
	expect(files.get('Read me.txt')!.toString()).toContain('Poker Deck');
	await expect(dialog.getByTestId('print-export-status')).toHaveText('');
});

test('the same game makes smaller cards for another printer, and pages to print at home', async ({
	page
}) => {
	const dialog = await openExport(page);
	await dialog.getByText('MakePlayingCards or BoardGamesMaker').tap();
	await choose(page, dialog, 'Card size', 'Mini, 1.75 × 2.5 in');
	const files = unzipped((await downloaded(page, dialog)).file);
	// A numbered file for every copy.
	const villagers = [...files.keys()].filter((n) => /^Cards\/\d+ Villager\.png$/.test(n));
	expect(villagers.length).toBeGreaterThan(1);
	expect(pixels(files.get(villagers[0])!)).toEqual([600, 825]);

	await dialog.getByText('Printing at home').tap();
	await choose(page, dialog, 'Paper', 'A4');
	const { name, file } = await downloaded(page, dialog);
	expect(name).toBe('werewolf.pdf');
	// A4 in points, on every page.
	const sizes = new Set(file.toString('latin1').match(/\/MediaBox \[[^\]]*\]/g));
	expect([...sizes]).toEqual(['/MediaBox [0 0 595.28 841.89]']);
});

test("someone else's game can't be printed, only played in Tabletop Simulator", async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	const dialog = await opened(page);
	await expect(dialog.getByText('Only its maker can print this game.')).toBeVisible();
	await expect(dialog.getByRole('radio', { name: 'Printing at home' })).toBeDisabled();
	await expect(dialog.getByRole('radio', { name: 'Tabletop Simulator' })).toBeChecked();
});
