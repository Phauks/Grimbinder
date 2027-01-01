import { expect, test, type Page } from '@playwright/test';
import { NIGHT_SNOW } from './backgrounds.ts';
import { hostCall, seatOf, sit } from './in-the-call.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Rooms to talk apart by day (plan M231; Trevor's pick, 2026-12-31: "A: List"): one list for
// players and the Storyteller. Who hears whom is unit tested (core/sync/room-voice.test.ts).

const places = (device: Page) => device.getByTestId('places');
const rowOf = (device: Page, name: string) =>
	places(device).getByTestId('place-row').filter({ hasText: name });

/** Adds a place from the Storyteller's list, for `holds` people. */
async function addPlace(page: Page, name: string, holds?: string) {
	await places(page).getByRole('button', { name: 'Add a room' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Add a room' });
	await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
	if (holds) {
		await dialog.getByRole('combobox', { name: 'Holds' }).tap();
		await page.getByRole('option', { name: holds, exact: true }).tap();
	}
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(rowOf(page, name)).toBeVisible();
}

test('players go to places the Storyteller adds, limits, locks and calls them back from', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const code = await hostCall(page);
	const session = await openPane(page, 'Call');
	await session.getByText('Video', { exact: true }).tap();
	await closePane(page);
	const [ann, bea, cal] = await Promise.all([
		sit(browser, testInfo, code, 'Ann', 1),
		sit(browser, testInfo, code, 'Bea', 2),
		sit(browser, testInfo, code, 'Cal', 3)
	]);
	await openPane(page, 'Rooms');
	await addPlace(page, 'Porch', '2 people');
	await addPlace(page, 'Cellar');
	for (const { phone } of [ann, bea, cal]) await openTab(phone, 'Rooms');

	// Going there: the list, the middle of the board and the others' boards all say so.
	const go = rowOf(ann.phone, 'Porch').getByRole('button', { name: 'Go to Porch' });
	expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
	await go.tap();
	await expect(rowOf(ann.phone, 'Porch')).toContainText('Here');
	await expect(rowOf(cal.phone, 'Porch').getByTestId('place-count')).toHaveText('1 of 2');
	await rowOf(bea.phone, 'Porch').getByRole('button', { name: 'Go to Porch' }).tap();
	await expect(
		rowOf(cal.phone, 'Porch').getByRole('button', { name: 'Porch is full' })
	).toBeDisabled();
	await openTab(ann.phone, 'Grim');
	const centre = ann.phone.getByTestId('place-centre');
	await expect(centre).toContainText('Porch');
	await openTab(cal.phone, 'Grim');
	await expect(cal.phone.getByTestId('place-mark')).toHaveText(['Porch', 'Porch']);
	await expect(seatOf(cal.phone, 3).getByTestId('place-mark')).toHaveCount(0);

	// While everyone else sees their cameras, the people there are told.
	const told = centre.getByTestId('seen-outside');
	await expect(told).toHaveCount(0);
	await places(page).getByRole('combobox', { name: 'Outside a room, people see' }).tap();
	await page.getByRole('option', { name: 'Faces, without sound' }).tap();
	await expect(told).toBeVisible();

	// Back to Town from the middle of the board.
	await centre.getByRole('button', { name: 'Go to Town' }).tap();
	await expect(centre).toHaveCount(0);
	await expect(cal.phone.getByTestId('place-mark')).toHaveCount(1);

	// The Storyteller moves someone, joins them, and locks the place.
	await rowOf(page, 'Town').getByRole('button', { name: 'Move Cal' }).tap();
	await page.getByRole('menuitem', { name: 'Move to Cellar' }).tap();
	await expect(rowOf(page, 'Cellar')).toContainText('Cal');
	await expect(cal.phone.getByTestId('place-centre')).toContainText('Cellar');
	await rowOf(page, 'Cellar').getByRole('button', { name: 'Join Cellar' }).tap();
	await openTab(ann.phone, 'Rooms');
	await expect(rowOf(ann.phone, 'Cellar')).toContainText('Storyteller');
	await rowOf(page, 'Cellar').getByRole('button', { name: 'Lock Cellar' }).tap();
	await expect(
		rowOf(ann.phone, 'Cellar').getByRole('button', { name: 'Cellar is locked' })
	).toBeDisabled();

	// Renamed, with nobody moved.
	await rowOf(page, 'Cellar').getByRole('button', { name: 'Edit Cellar' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Edit room' });
	await dialog.getByRole('textbox', { name: 'Name' }).fill('Stables');
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(rowOf(ann.phone, 'Stables')).toContainText('Cal');

	// Who went where, the newest first.
	const moves = page.getByTestId('place-moves').getByRole('listitem');
	await expect(moves.first()).toContainText('to Cellar');
	await expect(moves.last()).toContainText('Ann to Porch');

	// Hidden from people outside: Bea, in the Porch, no longer sees who is in the Stables.
	await places(page).getByRole('combobox', { name: 'Outside a room, people see' }).tap();
	await page.getByRole('option', { name: 'Nothing' }).tap();
	await openTab(bea.phone, 'Rooms');
	await expect(rowOf(bea.phone, 'Stables')).toContainText('Hidden');
	await expect(rowOf(bea.phone, 'Stables')).not.toContainText('Cal');
	await expect(rowOf(bea.phone, 'Porch')).toContainText('Bea');
	await expect(rowOf(page, 'Stables')).toContainText('Cal');

	// Nobody moves themselves while the Storyteller says so.
	const free = places(page).getByRole('checkbox', { name: 'Players move themselves' });
	await places(page).getByText('Players move themselves', { exact: true }).tap();
	await expect(free).not.toBeChecked();
	await expect(
		rowOf(ann.phone, 'Porch').getByRole('button', { name: 'Go to Porch' })
	).toBeDisabled();

	// Closing a place sends its people to Town, and Back to town everyone else.
	await rowOf(page, 'Stables').getByRole('button', { name: 'Edit Stables' }).tap();
	await dialog.getByRole('button', { name: 'Delete room' }).tap();
	await expect(rowOf(page, 'Stables')).toHaveCount(0);
	await expect(rowOf(page, 'Town')).toContainText('Cal');
	await places(page).getByRole('button', { name: 'Back to town' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(rowOf(page, 'Porch')).not.toContainText('Bea');
	await expect(rowOf(page, 'Town')).toContainText('Bea');
	await closePane(page);
	await Promise.all([ann, bea, cal].map(({ context }) => context.close()));
});

test('the board takes on the background of the place someone is in @data-check', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'item.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(NIGHT_SNOW))
	});
	await expect(page.getByTestId('library-background-preview')).toBeVisible();
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const code = await hostCall(page);
	const ann = await sit(browser, testInfo, code, 'Ann', 1);

	await openPane(page, 'Rooms');
	await places(page).getByRole('button', { name: 'Add a room' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Add a room' });
	await dialog.getByRole('textbox', { name: 'Name' }).fill('Porch');
	await dialog.getByRole('button', { name: 'Night snow' }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(rowOf(page, 'Porch').locator('.swatch')).toHaveAttribute('style', /url\("data:/);

	const board = ann.phone.getByTestId('preview-background');
	// The game's own wallpaper, until someone goes to a place with a background.
	const own = (await board.getAttribute('data-layers'))!;
	expect(own).not.toBe('2');
	await openTab(ann.phone, 'Rooms');
	await rowOf(ann.phone, 'Porch').getByRole('button', { name: 'Go to Porch' }).tap();
	await openTab(ann.phone, 'Grim');
	await expect(board).toHaveAttribute('data-layers', '2');
	await ann.phone.getByTestId('place-centre').getByRole('button', { name: 'Go to Town' }).tap();
	await expect(board).toHaveAttribute('data-layers', own);

	// Taken away again.
	await rowOf(page, 'Porch').getByRole('button', { name: 'Edit Porch' }).tap();
	const edit = page.getByRole('dialog', { name: 'Edit room' });
	await expect(edit.getByRole('button', { name: 'Night snow' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await edit.getByRole('button', { name: 'None', exact: true }).tap();
	await edit.getByRole('button', { name: 'Save' }).tap();
	await expect(rowOf(page, 'Porch').locator('.swatch')).toHaveCount(0);
	await ann.context.close();
});
