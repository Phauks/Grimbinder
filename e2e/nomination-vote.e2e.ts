import { expect, test, type Browser, type Page } from '@playwright/test';
import { openProfile, setPlayerName } from './player-name.ts';
import { openSoundSettings } from './board-menu.ts';
import { closePane, openPane, paneButton } from './players.ts';

// Votes on nominations from players' phones (plan M133; Trevor's pick for players, 2026-12-17:
// "B", on the board; the Storyteller taps the clock, his pick of 2026-12-22, "F"). What a phone may send and see is room-nomination-vote.test.ts's.

/** The demo game on its second day (Features), with a room open: its board, and its code. */
async function demoRoom(page: Page): Promise<string> {
	await page.goto('/features');
	const demo = () => page.evaluate(() => localStorage.getItem('grim-games:showcase:v1'));
	await expect.poll(demo).toContain('day');
	const { day: id } = JSON.parse((await demo())!) as { day: string };
	await page.goto(`/game/${id}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');
	await page.goto(`/game/${id}`);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	return code;
}

async function join(browser: Browser, use: object, code: string, name: string): Promise<Page> {
	const phone = await (await browser.newContext(use)).newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	return phone;
}

const seat = (page: Page, number: number) => page.getByTestId('seat').nth(number - 1);

test('a nomination opens a vote on the phones, counted round the table and recorded', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	// A game round a table keeps its votes there, and its board plain, until this is on.
	await expect(page.getByTestId('nomination-marks')).toHaveCount(0);
	await paneButton(page, 'Session', 'Game settings');
	const settings = page.getByRole('dialog', { name: 'Game settings' });
	await settings.getByRole('tab', { name: 'Players’ phones' }).tap();
	const setting = settings.getByRole('checkbox', {
		name: 'Votes on players’ phones',
		includeHidden: true
	});
	await expect(setting).not.toBeChecked();
	await settings.getByText('Votes on players’ phones', { exact: true }).tap();
	await expect(setting).toBeChecked();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await closePane(page);

	// Votes have sounds of their own (a sound designer's list, 2026-12-22).
	const sound = await openSoundSettings(page);
	for (const [moment, name] of [
		['A vote is counted', 'Hand bell'],
		['You raise your hand to vote', 'Train bell']
	]) {
		await sound.getByRole('combobox', { name: moment, exact: true }).tap();
		await page.getByRole('option', { name, exact: true }).tap();
	}
	await sound.getByRole('button', { name: 'Close' }).first().tap();
	await expect(sound).toBeHidden();

	const [cat, eve] = await Promise.all(
		['Cat', 'Eve'].map((name) => join(browser, info.project.use, code, name))
	);
	const [catHeard, eveHeard] = [cat, eve].map((phone) => {
		const heard: string[] = [];
		phone.on('request', (request) => {
			const file = /^\/sounds\/board\/(.*)\.mp3$/.exec(new URL(request.url()).pathname);
			if (file) heard.push(file[1]);
		});
		return heard;
	});
	await expect(cat.getByTestId('raise-hand')).toHaveCount(0);

	// Eve, in seat 5, nominates Gus.
	await seat(page, 5).getByTestId('nomination-marks').tap();
	const chooser = page.getByRole('dialog', { name: 'Who did Eve nominate?' });
	await chooser.getByText('Gus', { exact: true }).tap();
	const clock = page.getByTestId('nomination-vote');
	await expect(clock).toContainText('0 of 3');
	// The day can't go on to the execution with a vote open.
	await expect(page.getByRole('button', { name: 'Execution', exact: true })).toBeDisabled();

	// Cat raises a hand, and everyone sees it. Hal, dead with no phone here, has theirs raised by
	// a tap on their seat.
	const vote = cat.getByTestId('nomination-vote');
	await expect(vote).toContainText('Gus');
	await cat.getByRole('button', { name: 'Raise hand' }).tap();
	await expect(cat.getByRole('button', { name: 'Lower hand' })).toBeVisible();
	await expect(eve.getByTestId('vote-hand')).toHaveCount(1);
	// Their own hand is heard on their phone alone.
	await expect.poll(() => catHeard).toEqual(['train-bell']);
	expect(eveHeard).toEqual([]);
	await expect(page.getByTestId('vote-hand')).toHaveCount(1);
	await seat(page, 8).tap();
	await expect(cat.getByTestId('vote-hand')).toHaveCount(2);

	// The count goes round by itself, and waits when it is paused; a counted hand stays.
	await clock.getByRole('button', { name: 'Start the count' }).tap();
	await expect(vote).toContainText('2 of 3', { timeout: 15_000 });
	await expect.poll(() => eveHeard).toEqual(['hand-bell']);
	expect(catHeard).toContain('hand-bell');
	await clock.getByRole('button', { name: 'Pause the count' }).tap();
	await expect(cat.getByTestId('raise-hand')).toBeDisabled();
	await clock.getByRole('button', { name: 'Start the count' }).tap();

	// Everyone is counted, so the next tap saves the votes with the nomination, and the
	// phones' boards are their own again.
	const save = clock.getByRole('button', { name: 'Save the votes' });
	await expect(save).toBeVisible({ timeout: 15_000 });
	await save.tap();
	await expect(clock).toBeHidden();
	await expect(vote).toBeHidden();
	await expect(page.getByTestId('day-timer')).toBeVisible();
	await expect((await openPane(page, 'History')).getByText(', 2 voted').first()).toBeVisible();
});

test(
	'a nomination taken back, or Cancel, closes its vote',
	{ tag: '@data-check' },
	async ({ page }) => {
		await demoRoom(page);
		const id = new URL(page.url()).pathname.split('/')[2];
		await page.evaluate(
			(key) => localStorage.setItem(key, JSON.stringify({ phoneVotes: true })),
			`grim-games:game-settings:v1:${id}`
		);
		await page.reload();
		const clock = page.getByTestId('nomination-vote');
		const marks = seat(page, 5).getByTestId('nomination-marks');
		const chooser = page.getByRole('dialog', { name: 'Who did Eve nominate?' });
		await marks.tap();
		await chooser.getByText('Gus', { exact: true }).tap();
		await expect(clock).toBeVisible();
		await marks.tap();
		await chooser.getByRole('button', { name: 'None' }).tap();
		await expect(clock).toBeHidden();
		await marks.tap();
		await chooser.getByText('Gus', { exact: true }).tap();
		await clock.getByRole('button', { name: 'Cancel' }).tap();
		await expect(clock).toBeHidden();
		// The nomination itself stays.
		await expect(seat(page, 5).getByTestId('nominator-mark')).toHaveAttribute('data-on');
	}
);
