import { expect, test, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { befriend, sayAdult, signedIn } from './friends.ts';
import { openProfile } from './player-name.ts';
import { openTab } from './tabs.ts';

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
	await expect(dialog.getByRole('checkbox', { name: 'Also show to friends' })).toBeDisabled();
	const tile = (name: string) => dialog.getByRole('button', { name, exact: true });
	const box = (await tile('Bisexual').boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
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

	// Cleared, it leaves every screen at once.
	dialog = await editFlags(ana);
	await tile('Transgender').tap();
	await dialog.getByRole('button', { name: 'Show no flags' }).tap();
	await expect(about.locator('[data-flag]')).toHaveCount(0);
	await expect(seat.locator('[data-flag]')).toHaveCount(0);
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
	await ann.page.getByRole('button', { name: 'More actions' }).tap();
	await ann.page.getByRole('menuitem', { name: 'Report' }).tap();
	const report = ann.page.getByRole('dialog', { name: 'Report', exact: true });
	await report.getByRole('button', { name: 'Metadata' }).tap();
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
