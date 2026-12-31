import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { befriend, sayAdult, signedIn } from './friends.ts';
import { openProfile } from './player-name.ts';
import { paneButton } from './players.ts';
import { openTab } from './tabs.ts';
import { pageAction } from './page-actions.ts';

// Trevor, 2026-12-23: "enable flag usage, next to name or with images"; "Each person picks A or
// B" (beside the name, or a ring round the picture), and "All 18".

const flagsDialog = (page: Page) => page.getByRole('dialog', { name: 'Flags', exact: true });

async function editFlags(page: Page) {
	await page.getByRole('button', { name: 'Edit flags' }).tap();
	await expect(flagsDialog(page)).toBeVisible();
	return flagsDialog(page);
}

/** Puts the phone named `name` on the demo game's seat of that name. */
async function sit(board: Page, name: string) {
	await expect(board.locator(`[data-testid="seat"][aria-label*=": ${name},"]`)).toBeVisible();
}

test('a player picks flags for their name or picture, and only the people playing see them', async ({
	page,
	browser
}, { project }) => {
	test.slow();
	const code = await demoRoom(page);
	// The demo's players by name, so the board seats them as they join.
	const ana = await join(browser, project.use, code, 'Ana');
	const ben = await join(browser, project.use, code, 'Ben');
	const watcher = await join(browser, project.use, code, 'Zoe');
	await sit(page, 'Ana');

	const profile = await openProfile(ana);
	await expect(profile.getByTestId('flags-marks')).toHaveText('None');
	let dialog = await editFlags(ana);
	// Nothing is chosen for anyone, and who sees a flag is said before it is.
	await expect(dialog).toContainText('A flag can say something personal about you.');
	await expect(dialog.locator('[aria-pressed="true"]')).toHaveCount(0);
	await expect(dialog.locator('[aria-pressed]')).toHaveCount(18);
	await expect(dialog.getByRole('button', { name: 'Show this flag' })).toBeDisabled();
	await expect(dialog.getByRole('checkbox', { name: 'Also show to friends' })).not.toBeChecked();
	const tile = (name: string) => dialog.getByRole('button', { name, exact: true });
	const box = (await tile('Bisexual').boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
	await dialog.getByRole('button', { name: 'Countries and territories' }).tap();
	await expect(dialog.locator('[aria-pressed]')).toHaveCount(18 + 262);
	const search = dialog.getByRole('searchbox', { name: 'Search countries and territories' });
	await search.fill("cote d'");
	await expect(dialog.locator('[aria-pressed]')).toHaveCount(18 + 1);
	await expect(tile('Côte d’Ivoire').locator('img')).toHaveJSProperty('complete', true);
	await search.fill('');
	await tile('Pride').tap();
	await tile('Transgender').tap();
	// A third takes the first one's place.
	await tile('Bisexual').tap();
	await expect(tile('Pride')).toHaveAttribute('aria-pressed', 'false');
	// Cancelled, nothing is kept or sent.
	await dialog.getByRole('button', { name: 'Cancel' }).tap();
	await expect(profile.getByTestId('flags-marks')).toHaveText('None');

	dialog = await editFlags(ana);
	await tile('Transgender').tap();
	await tile('Bisexual').tap();
	await dialog.getByRole('button', { name: 'Show these flags' }).tap();
	await expect(dialog).toBeHidden();
	await expect(profile.getByRole('img', { name: 'Transgender flag' })).toBeVisible();

	// On the board, in Ana's name and for a screen reader.
	const seat = page.locator('[data-testid="seat"][aria-label*=": Ana,"]');
	await expect(seat.locator('[data-flag]')).toHaveCount(2);
	await expect(seat).toHaveAttribute('aria-label', /Transgender flag, Bisexual flag$/);
	// On another player's phone, but not on a spectator's or the table's shared screen.
	await openTab(ben, 'Grim');
	const seen = (on: Page) => on.getByTestId('grim-seat').filter({ hasText: 'Ana' });
	await expect(seen(ben).locator('[data-flag]')).toHaveCount(2);
	await openTab(watcher, 'Grim');
	await expect(seen(watcher)).toBeVisible();
	const town = await (await browser.newContext(project.use)).newPage();
	await town.goto(`/town/${code}`);
	await expect(seen(town)).toBeVisible();
	for (const other of [watcher, town]) await expect(other.locator('[data-flag]')).toHaveCount(0);

	// Ana's profile on Ben's phone names them.
	await seen(ben).tap();
	await ben.getByRole('button', { name: 'Profile: Ana' }).tap();
	const about = ben.getByRole('dialog', { name: /^Ana/ }).last();
	await expect(about.getByRole('img', { name: 'Bisexual flag' })).toBeVisible();

	// A ring round the picture is one flag, and leaves the name.
	dialog = await editFlags(ana);
	await dialog.getByText('Around your picture', { exact: true }).tap();
	await expect(dialog.locator('[aria-pressed="true"]')).toHaveText('Transgender');
	await dialog.getByRole('button', { name: 'Show this flag' }).tap();
	await expect(about.getByTestId('flag-ring')).toHaveAttribute('data-flag', 'trans');
	await expect(about.getByTestId('name-flags')).toHaveCount(0);

	// A country's flag is one of the choices, and comes first once chosen.
	dialog = await editFlags(ana);
	await dialog.getByRole('button', { name: 'Countries and territories' }).tap();
	await search.fill('wales');
	await tile('Wales').tap();
	await dialog.getByRole('button', { name: 'Show this flag' }).tap();
	await expect(about.getByRole('img', { name: 'Wales flag' })).toBeVisible();

	// Cleared, it leaves every screen at once.
	dialog = await editFlags(ana);
	await expect(dialog.locator('[aria-pressed]').nth(18)).toHaveText('Wales');
	await tile('Wales').tap();
	await dialog.getByRole('button', { name: 'Show no flags' }).tap();
	await expect(about.locator('[data-flag]')).toHaveCount(0);
	await expect(seat.locator('[data-flag]')).toHaveCount(0);
});

// Trevor, 2026-12-31: "Under the name", and "Should be on public town as well for pronouns".
test("a player's pronouns sit under their name on the board, on players' grims and on Public Town", async ({
	page,
	browser
}, { project }) => {
	test.slow();
	const code = await demoRoom(page);
	const ana = await join(browser, project.use, code, 'Ana');
	const ben = await join(browser, project.use, code, 'Ben');
	const watcher = await join(browser, project.use, code, 'Zoe');
	const town = await (await browser.newContext(project.use)).newPage();
	await town.goto(`/town/${code}`);
	await openProfile(ana);
	await ana.getByRole('button', { name: 'Edit pronouns' }).tap();
	const dialog = ana.getByRole('dialog', { name: 'Pronouns', exact: true });
	await dialog.getByRole('button', { name: 'she/her', exact: true }).tap();
	await dialog.getByRole('button', { name: 'Save', exact: true }).tap();

	const seat = page.locator('[data-testid="seat"][aria-label*=": Ana,"]');
	await expect(seat).toHaveAttribute('aria-label', /: Ana, she\/her,/);
	const under = (on: Page) => on.getByTestId('seat-pronouns');
	await expect(seat.getByTestId('seat-pronouns')).toHaveText('she/her');
	await openTab(ben, 'Grim');
	await openTab(watcher, 'Grim');
	for (const board of [ben, town]) await expect(under(board)).toHaveText('she/her');
	await expect(watcher.getByTestId('grim-seat').filter({ hasText: 'Ana' })).toBeVisible();
	await expect(under(watcher)).toHaveCount(0);

	// The longest anyone can write stays within the token.
	await ana.getByRole('button', { name: 'Edit pronouns' }).tap();
	await dialog
		.getByRole('textbox', { name: 'Your pronouns' })
		.fill('she/they, any will do for me!!');
	await dialog.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(under(page)).toContainText('any will do');
	const [line, token] = [await under(page).boundingBox(), await seat.boundingBox()];
	expect(line!.width).toBeLessThanOrEqual(token!.width);
});

/** How many pixels of a PNG are the Transgender flag's blue, which nothing else on a board is. */
function flagBlue(page: Page, png: Buffer): Promise<number> {
	return page.evaluate(async (b64) => {
		const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
		const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
		ctx.drawImage(bitmap, 0, 0);
		const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
		const near = (at: number, want: number) => Math.abs(data[at] - want) <= 3;
		let found = 0;
		for (let i = 0; i < data.length; i += 4)
			if (near(i, 0x5b) && near(i + 1, 0xce) && near(i + 2, 0xfa)) found++;
		return found;
	}, png.toString('base64'));
}

/** Everything the app keeps on this device: its local storage and every record it saved. */
function kept(page: Page): Promise<string> {
	return page.evaluate(async () => {
		const done = <T>(request: IDBRequest<T>) =>
			new Promise<T>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
		const all: unknown[] = [{ ...localStorage }];
		for (const { name } of await indexedDB.databases()) {
			const db = await done(indexedDB.open(name!));
			for (const store of db.objectStoreNames)
				all.push(name, await done(db.transaction(store).objectStore(store).getAll()));
			db.close();
		}
		return JSON.stringify(all);
	});
}

test("a player's flags are in no picture of the board and in no saved game @data-check", async ({
	page,
	browser
}, { project }) => {
	test.slow();
	const code = await demoRoom(page);
	const ana = await join(browser, project.use, code, 'Ana');
	const ben = await join(browser, project.use, code, 'Ben');
	await openProfile(ana);
	const dialog = await editFlags(ana);
	await dialog.getByRole('button', { name: 'Transgender', exact: true }).tap();
	await dialog.getByRole('button', { name: 'Show this flag' }).tap();
	await openTab(ben, 'Grim');
	for (const board of [page, ben]) await expect(board.locator('[data-flag]')).toHaveCount(1);
	expect(await flagBlue(page, await page.screenshot())).toBeGreaterThan(10);

	// The picture of the finished board, which goes to anyone it is sent to.
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.locator('[data-flag]')).toHaveCount(1);
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Export game', exact: true }).tap();
	const download = page.waitForEvent('download');
	const exporting = page.getByRole('dialog', { name: 'Export game' });
	await exporting.getByRole('button', { name: 'Image', exact: true }).tap();
	const picture = readFileSync(await (await download).path());
	expect(await flagBlue(page, picture)).toBe(0);
	// The board has them again.
	await expect(page.locator('[data-flag]')).toHaveCount(1);

	// Neither the Storyteller's saved game nor what another player's phone keeps has them.
	for (const device of [page, ben]) {
		const saved = await kept(device);
		expect(saved).toContain(device === page ? 'Ana' : code);
		expect(saved).not.toMatch(/"trans\\*"/);
	}
	expect(await kept(ana)).toMatch(/"trans\\*"/);
});

test('flags show to friends, and to everyone at 18 or over, only once each is turned on', async ({
	browser
}) => {
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);
	await bob.page.goto('/profile');
	let dialog = await editFlags(bob.page);
	const everyone = dialog.getByRole('checkbox', {
		name: 'Also show to everyone on my profile page'
	});
	// The page itself isn't open to everyone yet.
	await expect(everyone).toBeDisabled();
	await dialog.getByRole('button', { name: 'Nonbinary', exact: true }).tap();
	await dialog.getByText('Also show to friends', { exact: true }).tap();
	await dialog.getByRole('button', { name: 'Show this flag' }).tap();

	await expect(async () => {
		await ann.page.goto('/friends');
		await expect(ann.page.getByRole('img', { name: 'Nonbinary flag' })).toBeVisible({
			timeout: 3000
		});
	}).toPass();
	await ann.page.goto(`/u/${bob.username}`);
	const line = ann.page.getByTestId('profile-games');
	await expect(line.getByRole('img', { name: 'Nonbinary flag' })).toBeVisible();
	// A report takes along the flag Ann sees: no admin could see it otherwise.
	await (await pageAction(ann.page, 'Report')).tap();
	const report = ann.page.getByRole('dialog', { name: 'Report', exact: true });
	await report.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(report).toContainText('Flags on the profile: Nonbinary');

	const stranger = await (await browser.newContext(test.info().project.use)).newPage();
	const look = stranger.getByTestId('profile-look');
	await bob.page.getByText('Show my profile to everyone', { exact: true }).tap();
	await expect(async () => {
		await stranger.goto(`/u/${bob.username}`);
		await expect(look).toBeVisible({ timeout: 3000 });
	}).toPass();
	await expect(stranger.locator('[data-flag]')).toHaveCount(0);
	dialog = await editFlags(bob.page);
	await dialog.getByText('Also show to everyone on my profile page', { exact: true }).tap();
	await sayAdult(bob.page);
	await expect(everyone).toBeChecked();
	await dialog.getByRole('button', { name: 'Show this flag' }).tap();
	await expect(async () => {
		await stranger.reload();
		await expect(stranger.getByRole('img', { name: 'Nonbinary flag' }).first()).toBeVisible({
			timeout: 3000
		});
	}).toPass();
});

// Trevor (2026-12-25): "Check for other similar button issues". Signed out, these were greyed out
// without saying why.
test('signed out, the profile controls that need an account ask to sign in', async ({ page }) => {
	await page.goto('/profile');
	const back = async () => {
		await expect(page.getByTestId('sign-in')).toContainText(
			'Sign in to show this on your profile.'
		);
		await page.getByRole('button', { name: 'Back', exact: true }).tap();
		await expect(page.getByTestId('sign-in')).toBeHidden();
	};
	const everyone = page.getByRole('checkbox', {
		name: 'Show my profile to everyone',
		includeHidden: true
	});
	await page.getByText('Show my profile to everyone', { exact: true }).tap();
	await back();
	await expect(everyone).not.toBeChecked();

	await page.getByRole('button', { name: 'Edit links' }).tap();
	await back();

	const dialog = await editFlags(page);
	const friends = dialog.getByRole('checkbox', {
		name: 'Also show to friends',
		includeHidden: true
	});
	await dialog.getByText('Also show to friends', { exact: true }).tap();
	await back();
	await expect(dialog).toBeVisible();
	await expect(friends).not.toBeChecked();
});
