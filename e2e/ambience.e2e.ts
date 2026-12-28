import { openTab } from './tabs.ts';
import { openPane } from './players.ts';
import { walkThrough } from './night-step.ts';
import { expectInRoom } from './player-status.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';
import { withCallService } from './call-service.ts';
import { openCogSettings } from './player-name.ts';

// Day and night sound (plan U3, Trevor 2026-10-26: "Ambient sound during the day or night",
// one recording at a time, Trevor's pick of the same day): off until turned on, and only once
// the first night begins does the night's recording play. Never on the Storyteller's own
// device (Trevor, 2026-10-30: "Do not play audio from storytellers device ... Only play remote
// on other devices"): the phones in the room fetch and play it, and the board fetches nothing.
// Phones play it only when Play on is phones alone (audio audit, 2026-11-12): many phones
// playing one recording a moment apart smear it into an echo, so with the Town Square in Play
// on, only the town plays it. Players in a call are apart, as online, so theirs play it then too.

/** Gives Seat 1 the Outlaw, so the bank offers Start game, and starts the first night. */
async function startNight(page: Page): Promise<void> {
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'Start game', exact: true })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	const strip = walkThrough(page);
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
}

test('day and night sound plays on phones in the room once the night begins, never the board', async ({
	page,
	browser
}, testInfo) => {
	const onBoard: string[] = [];
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/sounds/ambience/')) onBoard.push(path);
	});
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	const fetched: string[] = [];
	phone.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/sounds/ambience/')) fetched.push(path);
	});
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	// Any tap lets the page make sounds later (browsers' rule).
	await openTab(phone, 'Script');
	await page.goto(board);

	// From the board's ⋯ > Settings, which opens all of Settings (Trevor, 2026-10-27).
	await openSettingsDialog(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	await expect(settings.getByRole('heading', { name: 'Day and night sound' })).toBeVisible();
	const on = settings.getByRole('checkbox', { name: 'Play during the game' });
	await expect(on).not.toBeChecked();
	// Every row is in place while it is off, disabled.
	await expect(settings.getByRole('slider', { name: 'Level', exact: true })).toBeDisabled();
	const night = settings.getByRole('combobox', { name: 'Night sound' });
	await expect(night).toContainText('Evening meadow');
	await expect(night).toBeDisabled();
	await expect(settings.getByRole('combobox', { name: 'Day sound' })).toBeDisabled();

	await settings.getByText('Play during the game', { exact: true }).tap();
	await expect(on).toBeChecked();
	await expect(night).toBeEnabled();
	await expect(settings.getByRole('slider', { name: 'Level', exact: true })).toBeEnabled();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();
	// Nothing plays in Setup, so nothing is fetched yet.
	expect(fetched).toEqual([]);

	await startNight(page);

	// Play on includes the Town Square by default, so the phone stays quiet.
	await page.waitForTimeout(1000);
	expect(fetched).toEqual([]);

	await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	await settings.getByRole('combobox', { name: 'Play on' }).tap();
	await page.getByRole('option', { name: 'Players’ devices', exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();

	// The night's recording starts at once on the phone, the Evening meadow by default, and it
	// is the only one playing.
	await expect.poll(() => fetched).toContain('/sounds/ambience/night-meadow.mp3');
	expect(fetched.filter((path) => path.startsWith('/sounds/ambience/night-'))).toEqual([
		'/sounds/ambience/night-meadow.mp3'
	]);
	expect(onBoard).toEqual([]);
	await phoneContext.close();
});

// An online game with no Town Square heard none of it with Play on as it comes (found
// 2026-12-24): players in a call are apart, so no one else's device is there to hear.
test(
	'players in a call hear day and night sound with Play on as it comes',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await toBoard(page);
		const board = new URL(page.url()).pathname;
		await page.goto(`${board}/room`);
		await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
		const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

		const phoneContext = await browser.newContext({ ...testInfo.project.use });
		const phone = await phoneContext.newPage();
		const fetched: string[] = [];
		phone.on('request', (request) => {
			const path = new URL(request.url()).pathname;
			if (path.startsWith('/sounds/ambience/')) fetched.push(path);
		});
		await withCallService(phone);
		await phone.goto(`/join/${code}`);
		await expectInRoom(phone);
		// This player has day and night sound off on their device, to begin with.
		const theirs = await openCogSettings(phone);
		await theirs
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'Sound' })
			.tap();
		const device = theirs.getByText('Day and night sound on this device', { exact: true });
		await device.tap();
		await theirs.getByRole('button', { name: 'Close' }).first().tap();
		await expect(theirs).toBeHidden();
		await openTab(phone, 'Script');

		await page.goto(board);
		await openSettingsDialog(page);
		const settings = page.getByRole('dialog', { name: 'Settings' });
		await settings
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'Sound' })
			.tap();
		await settings.getByText('Play during the game', { exact: true }).tap();
		await settings.getByRole('button', { name: 'Close' }).tap();
		await expect(settings).toBeHidden();
		await startNight(page);
		// At one table, the Town Square alone plays it.
		await page.waitForTimeout(1000);
		expect(fetched).toEqual([]);

		const session = await openPane(page, 'Call');
		await session.getByText('Voice', { exact: true }).tap();
		// In the call they are apart, but their own switch is still off.
		await phone.waitForTimeout(1000);
		expect(fetched).toEqual([]);
		const again = await openCogSettings(phone);
		await again
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'Sound' })
			.tap();
		await again.getByText('Day and night sound on this device', { exact: true }).tap();
		await expect.poll(() => fetched).toContain('/sounds/ambience/night-meadow.mp3');
		await phoneContext.close();
	}
);
