import { walkThrough } from './night-step.ts';
import { expectInRoom } from './player-status.ts';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { ACCEPTED_TERMS } from './accepted-terms.ts';
import { pickScript, toBoard } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';
import { openCogSettings, openProfile, setPlayerName } from './player-name.ts';
import { pickExecuted, startExecution } from './execution.ts';
import { openSoundSettings, playSound } from './board-menu.ts';
import { recording } from './recordings.ts';

// Players opt in or out of the Storyteller's sounds on their phone (Trevor, 2026-11-14: "make
// it so that players can opt in or out of this feature ... have them just approve and be able
// to turn on or off"). Asked on joining a room (his pick, B), the answer kept for later games
// ("save setting between games"), and changed with a switch in Settings > Sound.

/** Starts a First Round game with one Outlaw, in a room, and says the room code. */
async function roomGame(page: Page): Promise<{ board: string; code: string }> {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	return { board, code };
}

/** Turns on day and night sound for players' phones alone, in the board's Settings > Sound. */
async function soundOnPhones(page: Page): Promise<void> {
	await openSettingsDialog(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	await settings.getByText('Play during the game', { exact: true }).tap();
	await settings.getByRole('combobox', { name: 'Play on' }).tap();
	await page.getByRole('option', { name: 'Players’ devices', exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(settings).toBeHidden();
}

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
	await expect(walkThrough(page).or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
}

/** A device that accepted the Terms and has said nothing about sounds. */
const neverAsked = (testInfo: TestInfo) => ({
	cookies: [],
	origins: [{ origin: testInfo.project.use.baseURL!, localStorage: [ACCEPTED_TERMS] }]
});

test('a player is asked on joining, plays nothing until they say yes, and is not asked again', async ({
	page,
	browser
}, testInfo) => {
	// A whole room, a night and a reload: about 17 seconds here, over 30 on a busy runner.
	test.setTimeout(60_000);
	const { code } = await roomGame(page);
	await soundOnPhones(page);

	// A phone that has never answered.
	const phoneContext = await browser.newContext({
		...testInfo.project.use,
		storageState: neverAsked(testInfo)
	});
	const phone = await phoneContext.newPage();
	const fetched: string[] = [];
	phone.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/sounds/ambience/')) fetched.push(path);
	});
	await phone.goto(`/join/${code}`);
	const question = phone.getByRole('alertdialog', {
		name: 'Allow the Storyteller to play sounds on this device?'
	});
	// Its name first, with the sounds in the same dialog (Trevor, 2026-12-23).
	const name = phone.getByRole('dialog', { name: 'Your name' });
	await expect(name.getByRole('textbox', { name: 'Your name' })).toBeFocused();
	await expect(question).toBeHidden();
	await name.getByRole('textbox').fill('Dana');
	const sounds = name.getByRole('checkbox', { name: 'Play the Storyteller’s sounds' });
	await expect(sounds).toBeChecked();
	await name.getByText('Play the Storyteller’s sounds').tap();
	await expect(sounds).not.toBeChecked();
	await name.getByRole('button', { name: 'Save' }).tap();
	await expect(name).toBeHidden();
	await expect(question).toBeHidden();

	// No: the night's recording never reaches this phone.
	await startNight(page);
	await phone.waitForTimeout(1000);
	expect(fetched).toEqual([]);

	// The answer is kept: back in the room, nobody asks again.
	await phone.reload();
	await expectInRoom(phone);
	await phone.waitForTimeout(500);
	await expect(question).toBeHidden();

	// Settings > Sound changes it, and the night's recording starts at once. The cog opens
	// Theme, whose own cog opens Settings (Trevor, 2026-11-18).
	const settings = await openCogSettings(phone);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	const toggle = settings.getByRole('checkbox', { name: 'Allow the Storyteller to play sounds' });
	await expect(toggle).not.toBeChecked();
	await settings.getByText('Allow the Storyteller to play sounds', { exact: true }).tap();
	await expect(toggle).toBeChecked();
	await expect.poll(() => fetched).toContain('/sounds/ambience/night-meadow.mp3');
	await phoneContext.close();
});

test('saying yes on joining plays the Storyteller’s sounds', async ({
	page,
	browser
}, testInfo) => {
	const { code } = await roomGame(page);
	await soundOnPhones(page);
	const phoneContext = await browser.newContext({
		...testInfo.project.use,
		storageState: neverAsked(testInfo)
	});
	const phone = await phoneContext.newPage();
	const fetched: string[] = [];
	phone.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/sounds/ambience/')) fetched.push(path);
	});
	await phone.goto(`/join/${code}`);
	const name = phone.getByRole('dialog', { name: 'Your name' });
	await name.getByRole('textbox').fill('Dana');
	await name.getByRole('button', { name: 'Save' }).tap();
	await expect(name).toBeHidden();
	await startNight(page);
	await expect.poll(() => fetched).toContain('/sounds/ambience/night-meadow.mp3');
	await phoneContext.close();
});

test('a player who has a name is asked about the sounds alone', async ({
	page,
	browser
}, testInfo) => {
	const { code } = await roomGame(page);
	await soundOnPhones(page);
	const phoneContext = await browser.newContext({
		...testInfo.project.use,
		storageState: neverAsked(testInfo)
	});
	const phone = await phoneContext.newPage();
	await phone.addInitScript(() =>
		localStorage.setItem('grim-games-room-name', JSON.stringify('Dana'))
	);
	await phone.goto(`/join/${code}`);
	const question = phone.getByRole('alertdialog', {
		name: 'Allow the Storyteller to play sounds on this device?'
	});
	await question.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(question).toBeHidden();
	await expect(phone.getByRole('dialog', { name: 'Your name' })).toBeHidden();
	await phoneContext.close();
});

const BELL = recording('dusk-bell.wav');
const MUSIC = recording('Music_Night.wav', 300);
/** That a page unpacked a recording to play, as `noteRecordings` notes it. */
const played = (file: { buffer: Buffer }) => new RegExp(` ${file.buffer.length} `);

/**
 * Adds the sound pack Harbour, a bell for Dusk and five minutes of night music, and leaves
 * Settings > Sound open. The music makes it larger than one value the room stores.
 */
async function addHarbour(page: Page): Promise<Locator> {
	const settings = await openSoundSettings(page);
	await settings.getByTestId('sound-packs').getByRole('button', { name: 'Add sound pack' }).tap();
	const add = page.getByRole('dialog', { name: 'Add sound pack' });
	await add.getByTestId('sound-pack-files').setInputFiles([BELL, MUSIC]);
	await add.getByRole('textbox', { name: 'Name' }).fill('Harbour');
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();
	return settings;
}

/** Notes on the page the size of each recording it unpacks to play. */
async function noteRecordings(page: Page): Promise<void> {
	await page.evaluate(() => {
		const decode = BaseAudioContext.prototype.decodeAudioData;
		BaseAudioContext.prototype.decodeAudioData = function (...args) {
			const noted = document.documentElement.dataset;
			noted.decoded = `${noted.decoded ?? ''} ${args[0].byteLength} `;
			return decode.apply(this, args);
		};
	});
}

// A pack's recordings stayed on the device that added it, so phones were silent whenever the
// Storyteller put one of its sounds on a moment (found 2026-12-22). The room carries the pack to
// them now, and one that isn't on the Workshop asks its player first (Trevor, 2026-12-18).
test(
	'phones play the Storyteller’s sound pack once trusted, and the moment’s default until then',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.setTimeout(60_000);
		const { code } = await roomGame(page);
		const settings = await addHarbour(page);
		const packs = settings.getByTestId('sound-packs');
		await packs.getByRole('button', { name: 'Use Harbour for game moments' }).tap();
		await expect(settings.getByRole('combobox', { name: 'Dusk', exact: true })).toContainText(
			'Harbour · Dusk bell'
		);
		await expect(settings.getByRole('combobox', { name: 'Night sound' })).toContainText(
			'Harbour · Music Night'
		);
		await settings.getByRole('button', { name: 'Close' }).first().tap();
		await expect(settings).toBeHidden();
		await soundOnPhones(page);

		const joins = async (answer: 'Cancel' | 'Add for this Session') => {
			const context = await browser.newContext({ ...testInfo.project.use });
			const phone = await context.newPage();
			const loaded: string[] = [];
			phone.on('request', (request) => {
				const path = new URL(request.url()).pathname;
				if (/^\/sounds\/board\/|\/sounds\/[0-9a-f]{64}$/.test(path)) loaded.push(path);
			});
			await phone.goto(`/join/${code}`);
			const ask = phone.getByRole('dialog', { name: 'This game uses' });
			await expect(ask.getByTestId('room-own-files')).toContainText('Harbour');
			await expect(ask.getByTestId('room-own-files')).toContainText('Sound pack');
			await expect(ask.getByTestId('room-own-files')).toContainText('2 sounds');
			// Nothing of the pack is loaded before its player says so.
			expect(loaded).toEqual([]);
			if (answer !== 'Cancel')
				await ask.getByText('I trust these files from the Storyteller').tap();
			await ask.getByRole('button', { name: answer }).tap();
			await expect(ask).toBeHidden();
			await expectInRoom(phone);
			return { context, phone, loaded };
		};
		const wary = await joins('Cancel');
		const trusting = await joins('Add for this Session');
		await expect
			.poll(() => trusting.loaded)
			.toEqual([expect.stringMatching(new RegExp(`^/api/room/${code}/sounds/[0-9a-f]{64}$`))]);
		await noteRecordings(trusting.phone);

		await startNight(page);
		await expect.poll(() => wary.loaded).toContain('/sounds/board/temple-bell.mp3');
		await expect(trusting.phone.locator('html')).toHaveAttribute('data-decoded', played(BELL));
		await expect(trusting.phone.locator('html')).toHaveAttribute('data-decoded', played(MUSIC));
		expect(trusting.loaded).not.toContain('/sounds/board/temple-bell.mp3');
		await wary.context.close();
		await trusting.context.close();
	}
);

// A pack no moment plays isn't sent to the room until the Storyteller plays one of its sounds.
test(
	'the Public Town plays a sound pack’s sound the Storyteller picks in the pane',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		const { code } = await roomGame(page);
		const settings = await addHarbour(page);
		await settings.getByRole('button', { name: 'Close' }).first().tap();
		await expect(settings).toBeHidden();
		const context = await browser.newContext({ ...testInfo.project.use });
		const town = await context.newPage();
		await town.goto(`/town/${code}`);
		await expect(town.getByTestId('grim-seat').first()).toBeVisible();
		await town.locator('body').tap();
		await noteRecordings(town);
		await playSound(page, 'Harbour · Dusk bell');
		await expect(town.locator('html')).toHaveAttribute('data-decoded', played(BELL));
		await context.close();
	}
);

// "Player sounds are only heard by the player it affects" (a sound designer's list, 2026-12-22):
// someone joining is heard by all, and the executed player hears their own death besides.
test(
	'everyone hears the room’s sounds, and a player alone hears their own',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.setTimeout(60_000);
		const { board, code } = await roomGame(page);
		const settings = await openSoundSettings(page);
		for (const [moment, sound] of [
			['A player joins', 'Hand bell'],
			['You die', 'Train bell']
		]) {
			await settings.getByRole('combobox', { name: moment, exact: true }).tap();
			await page.getByRole('option', { name: sound, exact: true }).tap();
		}
		await settings.getByRole('button', { name: 'Close' }).first().tap();
		await expect(settings).toBeHidden();

		const joins = async (name: string) => {
			const context = await browser.newContext({ ...testInfo.project.use });
			const phone = await context.newPage();
			const heard: string[] = [];
			phone.on('request', (request) => {
				const file = /^\/sounds\/board\/(.*)\.mp3$/.exec(new URL(request.url()).pathname);
				if (file) heard.push(file[1]);
			});
			await phone.goto(`/join/${code}`);
			await expectInRoom(phone);
			const profile = await openProfile(phone);
			await setPlayerName(phone, name);
			await phone.keyboard.press('Escape');
			await expect(profile).toBeHidden();
			return { context, heard };
		};
		const alex = await joins('Alex');
		await page.goto(`${board}/players`);
		await expect(page.getByTestId('room-player').filter({ hasText: 'Alex' })).toBeVisible();
		await page.goto(board);
		// Naming the seat as the phone is named seats it.
		await page.getByRole('button', { name: /^Seat 1:/ }).tap();
		const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
		await sheet.getByRole('button', { name: 'Edit player name' }).tap();
		await sheet.getByRole('textbox', { name: 'Player name' }).fill('Alex');
		await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
		const sam = await joins('Sam');
		await expect.poll(() => alex.heard).toContain('hand-bell');

		await startExecution(page);
		await pickExecuted(page, 'Seat 1');
		await expect.poll(() => sam.heard).toContain('gallows');
		await expect.poll(() => alex.heard, { timeout: 10_000 }).toContain('train-bell');
		expect(alex.heard).toContain('gallows');
		expect(sam.heard).not.toContain('train-bell');
		await alex.context.close();
		await sam.context.close();
	}
);

// "The audio may trigger some people ... make it so songs can be tagged and you can choose not to
// have those tags" (Trevor, 2026-12-24): tagged in the pack's editor, skipped by each device.
test(
	'a phone doesn’t play a recording tagged with what it skips, and does once it stops skipping',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.setTimeout(60_000);
		const { code } = await roomGame(page);
		const settings = await addHarbour(page);
		const packs = settings.getByTestId('sound-packs');
		await packs.getByRole('button', { name: 'Edit Harbour' }).tap();
		const editor = page.getByRole('dialog', { name: 'Harbour' });
		await editor.getByRole('button', { name: 'Tags for Night music' }).tap();
		const tags = page.getByRole('dialog', { name: 'Tags' });
		await tags.getByRole('button', { name: 'Voices', exact: true }).tap();
		await tags.getByRole('button', { name: 'Confirm' }).tap();
		await expect(tags).toBeHidden();
		await editor.getByRole('button', { name: 'Confirm' }).tap();
		await expect(editor).toBeHidden();
		await packs.getByRole('button', { name: 'Use Harbour for game moments' }).tap();
		await settings.getByRole('button', { name: 'Close' }).first().tap();
		await expect(settings).toBeHidden();
		await soundOnPhones(page);

		const context = await browser.newContext({ ...testInfo.project.use });
		const phone = await context.newPage();
		await phone.goto(`/join/${code}`);
		const ask = phone.getByRole('dialog', { name: 'This game uses' });
		await ask.getByText('I trust these files from the Storyteller').tap();
		await ask.getByRole('button', { name: 'Add for this Session' }).tap();
		await expect(ask).toBeHidden();
		await expectInRoom(phone);

		const sounds = async () => {
			const theirs = await openCogSettings(phone);
			await theirs
				.getByRole('navigation', { name: 'Settings sections' })
				.getByRole('button', { name: 'Sound' })
				.tap();
			return theirs;
		};
		const skipVoices = async () => {
			const theirs = await sounds();
			await theirs.locator('[data-search-label="Sounds to skip"]').getByRole('button').tap();
			const skip = phone.getByRole('dialog', { name: 'Sounds to skip' });
			await skip.getByRole('button', { name: 'Voices', exact: true }).tap();
			await skip.getByRole('button', { name: 'Close' }).tap();
			await expect(skip).toBeHidden();
			await theirs.getByRole('button', { name: 'Close' }).first().tap();
			await expect(theirs).toBeHidden();
		};
		await skipVoices();
		await noteRecordings(phone);
		await startNight(page);
		// The bell has no tag, so it plays; the night's music, tagged Voices, doesn't.
		await expect(phone.locator('html')).toHaveAttribute('data-decoded', played(BELL));
		await phone.waitForTimeout(500);
		await expect(phone.locator('html')).not.toHaveAttribute('data-decoded', played(MUSIC));

		await skipVoices();
		await expect(phone.locator('html')).toHaveAttribute('data-decoded', played(MUSIC));
		await context.close();
	}
);
