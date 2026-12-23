import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { closePane } from './players.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';
import { putReminder } from './reminder-bank.ts';

// Trevor (2026-11-19): the Valid Information eyes in a night step were not at its right edge.
// Every row's Show to player eye ends where the step's lines end: a marked row (the
// Washerwoman's, its reminders on the board) and the Fortune Teller's Yes or No too.

async function setCharacter(page: Page, seat: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${seat}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: `Character for Seat ${seat}` })
		.getByRole('button', { name, exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

async function pickPlayer(
	page: Page,
	section: ReturnType<Page['locator']>,
	label: string,
	seat: string
) {
	const select = section.getByRole('combobox', { name: label });
	await select.scrollIntoViewIfNeeded();
	const option = page.getByRole('option', { name: new RegExp(`${seat}$`) });
	await expect(async () => {
		if (!(await option.isVisible())) await select.tap();
		await expect(option).toBeVisible({ timeout: 1000 });
	}).toPass();
	await option.tap();
}

/** The right edge of each Valid Information eye in the step, and of the step's lines. */
async function edges(step: ReturnType<typeof nightStep>) {
	const eyes = await step
		.locator('[data-eye-rows] > li > .icon-button[data-outlined]')
		.evaluateAll((els) =>
			// Only those on screen: the other valid rows fold beneath a marked one.
			els
				.map((e) => e.getBoundingClientRect())
				.flatMap((r) => (r.width ? [Math.round(r.right)] : []))
		);
	const line = await step
		.locator('.step-line')
		.first()
		.evaluate((e) => Math.round(e.getBoundingClientRect().right));
	return { eyes, line };
}

test('every Valid Information eye is at the night step’s right edge', async ({ page }) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const cast = ['Washerwoman', 'Imp', 'Chef', 'Empath', 'Fortune Teller'];
	for (const [i, name] of cast.entries()) await setCharacter(page, i + 1, name);
	// The Washerwoman's reminders mark one row, drawn with the marked edge.
	await putReminder(page, 'Townsfolk', 3);
	await putReminder(page, 'Wrong', 4);

	const strip = walkThrough(page);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: /^(Start game|Run Night Order)$/ })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });

	for (const title of ['Washerwoman', 'Fortune Teller']) {
		for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
		await expect(name).toHaveText(title);
		await openWalkStep(page);
		const step = nightStep(page, title);
		await expect(step).toBeVisible();
		if (title === 'Washerwoman') await expect(step.locator('li[data-marked]')).toHaveCount(1);
		if (title === 'Fortune Teller') {
			const section = step.getByTestId('night-yes-no');
			await pickPlayer(page, section, 'First player chosen', 'Seat 2');
			await pickPlayer(page, section, 'Second player chosen', 'Seat 3');
			await expect(section.getByRole('button', { name: 'Show to player' })).toHaveCount(1);
		}
		const { eyes, line } = await edges(step);
		expect(eyes.length).toBeGreaterThan(0);
		for (const right of eyes) expect(right).toBe(line);
		await page.screenshot({
			path: `test-results/valid-info-eyes-${title.replace(' ', '-')}-${test.info().project.name}.png`
		});
		await closePane(page);
	}
});

// Trevor (2026-12-23): "Cut off for investigator". The strip under the board on a phone listed the
// characters on one line, which ran off its right edge; they wrap, and the strip scrolls.
test('the night strip shows its character, seat and Valid Information names whole', async ({
	page
}) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	// Beside the board the pane shows the step instead of the strip.
	test.skip(test.info().project.name !== 'phone', 'the strip is the phone’s');
	const cast = ['Washerwoman', 'Investigator', 'Ravenkeeper', 'Scarlet Woman', 'Poisoner'];
	for (const [i, name] of cast.entries()) await setCharacter(page, i + 1, name);

	const strip = page.getByTestId('night-strip');
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: /^(Start game|Run Night Order)$/ })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(strip).toBeVisible();

	const name = strip.locator('[data-walk-name]');
	for (const title of ['Washerwoman', 'Investigator']) {
		for (let i = 0; i < 30 && (await name.textContent()) !== title; i++)
			await strip.getByRole('button', { name: 'Next step' }).tap();
		await expect(name).toHaveText(title);
		// The band over it too: the count beside it left "Washerwo… Se…".
		const band = strip.locator('.band-name, .band .trim');
		await expect(band).toHaveText([title, /^Seat \d$/]);
		expect(await band.evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth))).toEqual([
			0, 0
		]);
		await expect(strip.locator('.count')).toHaveText(/^\d of \d$/);
		const info = strip.getByTestId('night-suggested');
		await info.evaluate((e) => e.scrollIntoView({ block: 'end' }));
		await page.screenshot({
			path: `test-results/night-strip-${title}-${test.info().project.name}.png`
		});
		const cut = await info.evaluate((e) => {
			const edge = e.closest('.step')!.getBoundingClientRect().right;
			return [...e.querySelectorAll('.badge')]
				.filter((b) => {
					const label = b.querySelector('.trim')!;
					return b.getBoundingClientRect().right > edge || label.scrollWidth > label.clientWidth;
				})
				.map((b) => b.textContent.trim());
		});
		expect(await info.locator('.badge').count()).toBeGreaterThan(1);
		expect(cut).toEqual([]);
	}
});
