import { openTab } from './tabs.ts';
import { openPane } from './players.ts';
import { walkThrough } from './night-step.ts';
import { expectInRoom } from './player-status.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';
import { withCallService } from './call-service.ts';
import { openCogSettings } from './player-name.ts';
import { openSoundSettings } from './board-menu.ts';
import { addSoundPack, noteRecordings, played, recording, trustPack } from './recordings.ts';

// Day and night sound (plan U3, Trevor 2026-10-26: "Ambient sound during the day or night",
// one recording at a time, Trevor's pick of the same day): off until turned on, and only once
// the first night begins does the night's recording play, a sound pack's music (Trevor,
// 2026-12-28). Never on the Storyteller's own device (Trevor, 2026-10-30: "Do not play audio
// from storytellers device ... Only play remote on other devices"): the phones in the room play
// it, and the board never does.
// Phones play it only when Play on is phones alone (audio audit, 2026-11-12): many phones
// playing one recording a moment apart smear it into an echo, so with the Town Square in Play
// on, only the town plays it. Players in a call are apart, as online, so theirs play it then too.

const MUSIC = recording('Music_Night.wav', 300);

/** In Settings > Sound, already open, adds Harbour and puts its music under the night. */
async function nightMusic(page: Page, settings: Locator): Promise<void> {
	await addSoundPack(page, settings, 'Harbour', [MUSIC]);
	await settings.getByRole('combobox', { name: 'Night sound' }).tap();
	await page.getByRole('option', { name: 'Harbour · Music Night', exact: true }).tap();
}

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
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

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
	// The app has no recordings of its own.
	await expect(night).toContainText('None');
	await expect(night).toBeDisabled();
	await expect(settings.getByRole('combobox', { name: 'Day sound' })).toBeDisabled();

	await settings.getByText('Play during the game', { exact: true }).tap();
	await expect(on).toBeChecked();
	await expect(night).toBeEnabled();
	await expect(settings.getByRole('slider', { name: 'Level', exact: true })).toBeEnabled();
	await nightMusic(page, settings);
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(settings).toBeHidden();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await trustPack(phone);
	await expectInRoom(phone);
	// Any tap lets the page make sounds later (browsers' rule).
	await openTab(phone, 'Script');
	await noteRecordings(phone);
	// Counts what the board starts playing, once the choice's preview has.
	await page.evaluate(() => {
		const start = AudioBufferSourceNode.prototype.start;
		AudioBufferSourceNode.prototype.start = function (...args) {
			document.documentElement.dataset.played = 'yes';
			return start.apply(this, args);
		};
	});

	await startNight(page);

	// Play on includes the Town Square by default, so the phone stays quiet.
	await page.waitForTimeout(1000);
	await expect(phone.locator('html')).not.toHaveAttribute('data-decoded');

	await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	await settings.getByRole('combobox', { name: 'Play on' }).tap();
	await page.getByRole('option', { name: 'Players’ devices', exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();

	// The night's recording starts at once on the phone.
	await expect(phone.locator('html')).toHaveAttribute('data-decoded', played(MUSIC));
	await expect(page.locator('html')).not.toHaveAttribute('data-played');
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

		await page.goto(board);
		const settings = await openSoundSettings(page);
		await settings.getByText('Play during the game', { exact: true }).tap();
		await nightMusic(page, settings);
		await settings.getByRole('button', { name: 'Close' }).first().tap();
		await expect(settings).toBeHidden();

		const phoneContext = await browser.newContext({ ...testInfo.project.use });
		const phone = await phoneContext.newPage();
		await withCallService(phone);
		await phone.goto(`/join/${code}`);
		await trustPack(phone);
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
		await noteRecordings(phone);
		await startNight(page);
		// At one table, the Town Square alone plays it.
		await page.waitForTimeout(1000);
		await expect(phone.locator('html')).not.toHaveAttribute('data-decoded');

		const session = await openPane(page, 'Call');
		await session.getByText('Voice', { exact: true }).tap();
		// In the call they are apart, but their own switch is still off.
		await phone.waitForTimeout(1000);
		await expect(phone.locator('html')).not.toHaveAttribute('data-decoded');
		const again = await openCogSettings(phone);
		await again
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'Sound' })
			.tap();
		await again.getByText('Day and night sound on this device', { exact: true }).tap();
		await expect(phone.locator('html')).toHaveAttribute('data-decoded', played(MUSIC));
		await phoneContext.close();
	}
);
