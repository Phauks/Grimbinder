import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseCollection, chooseCustom, chooseScript, openModesAndRules } from './new-game.ts';

/**
 * Importing on New game (Trevor, 2026-12-22, picked "Collections or Custom"): the Script card's
 * Custom side takes a link, pasted JSON, a file or a photo over this device's own scripts, and
 * one Import box takes a script, rule, mode or game wherever it opens.
 */
const ruleset = (id: string) =>
	JSON.parse(
		readFileSync(new URL(`../src/lib/core/data/ruleset/${id}.json`, import.meta.url), 'utf8')
	) as Record<string, unknown>;
const BOTC_VERSION = ruleset('botc').version;

const dryGulch = [
	{ id: '_meta', name: 'Dry Gulch', author: 'Sample author' },
	...['washerwoman', 'chef', 'empath', 'monk', 'drunk', 'poisoner', 'imp']
];
const rule = {
	kind: 'special-rule',
	format: 2,
	id: 'high-noon',
	name: 'High Noon',
	games: [{ id: 'botc', version: BOTC_VERSION }],
	sources: [{ title: 'Our group', url: 'https://example.com/noon' }],
	setup: { text: ['On day 3, everyone must nominate.'] }
};

/** A game of one's own, made from Blood on the Clocktower's parts. */
function tumbleweed() {
	const header = ['id', 'name', 'version', 'source', 'about', 'categories'];
	return {
		kind: 'game',
		format: 2,
		id: 'tumbleweed',
		name: 'Tumbleweed',
		version: 1,
		sources: [],
		setup: {},
		game: Object.fromEntries(
			Object.entries(ruleset('botc')).filter(([key]) => !header.includes(key))
		)
	};
}

const list = (page: Page) => page.getByTestId('script-list');
const field = (page: Page) => page.getByTestId('script-import');
const box = (page: Page) => page.getByRole('dialog', { name: 'Import', exact: true });

/** Pastes as a phone or keyboard does: the field gets the clipboard's own text. */
async function paste(page: Page, text: string) {
	await field(page).evaluate((input, pasted) => {
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', pasted);
		input.dispatchEvent(
			new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
		);
	}, text);
}

test('Collections or Custom: nothing moves, and each side comes back as it was', async ({
	page
}) => {
	await page.goto('/new');
	await chooseCollection(page, 'Crowd favourites');
	await chooseScript(page, 'Catfishing');
	const side = page.getByTestId('script-side');
	const top = async () => (await list(page).boundingBox())!.y - (await side.boundingBox())!.y;
	await page.evaluate(() => document.fonts.ready);
	const before = await top();

	await chooseCustom(page);
	await expect(list(page)).toContainText('No scripts');
	expect(await top()).toBeCloseTo(before, 0);
	for (const name of ['Upload File', 'Take a Photo', 'Find scripts online']) {
		const size = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
		expect(size.width).toBeGreaterThanOrEqual(43.5);
		expect(size.height).toBeGreaterThanOrEqual(43.5);
	}
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		)
	).toBeLessThanOrEqual(0);

	// Pasted JSON is imported at once, line breaks and all, and chosen.
	await paste(page, JSON.stringify(dryGulch, null, 2));
	await expect(page.getByTestId('script-choice')).toHaveText('Dry Gulch');
	await expect(field(page)).toHaveValue('');
	expect(await top()).toBeCloseTo(before, 0);

	await chooseCollection(page, 'Crowd favourites');
	await expect(page.getByTestId('script-choice')).toHaveText('Catfishing');
	await chooseCustom(page);
	await expect(page.getByTestId('script-choice')).toHaveText('Dry Gulch');
});

test('a link typed in Custom imports its script; one that is refused opens the box with why', async ({
	page
}) => {
	await page.route('https://scripts.example/dry.json', (route) =>
		route.fulfill({ json: dryGulch })
	);
	await page.route('https://scripts.example/blocked.json', (route) => route.abort('failed'));
	await page.goto('/new');
	await chooseCustom(page);
	await field(page).fill('https://scripts.example/blocked.json');
	await field(page).press('Enter');
	await expect(box(page).getByTestId('import-text')).toHaveValue(
		'https://scripts.example/blocked.json'
	);
	await expect(box(page).getByRole('status')).toContainText('use Paste');
	await box(page).getByRole('button', { name: 'Cancel' }).tap();
	await expect(box(page)).toHaveCount(0);

	await field(page).fill('https://scripts.example/dry.json');
	await field(page).press('Enter');
	await expect(page.getByTestId('script-choice')).toHaveText('Dry Gulch');
	await expect(page.getByTestId('chosen-script')).toContainText('Sample author');
});

test('a rule imports by link in Modes and rules, turned on; its problems are all listed', async ({
	page
}) => {
	await page.route('https://scripts.example/rule.json', (route) => route.fulfill({ json: rule }));
	await page.goto('/new');
	const picks = await openModesAndRules(page);
	await picks.getByRole('button', { name: 'Import', exact: true }).tap();
	const text = box(page).getByTestId('import-text');
	await text.fill('{"format": 2, "id": "Bad Id"}');
	const confirm = box(page).getByRole('button', { name: 'Confirm' });
	// Measured once the app's font has loaded, as its lines are not as tall as the fallback's.
	await page.evaluate(() => document.fonts.ready);
	const cancel = box(page).getByRole('button', { name: 'Cancel' });
	const before = await cancel.boundingBox();
	await confirm.tap();
	await expect(box(page).getByRole('status')).toContainText('id: must be lower-case');
	await expect(box(page).getByRole('status')).toContainText('sources: must be a list of links');
	expect(await cancel.boundingBox()).toEqual(before);

	await text.fill('https://scripts.example/rule.json');
	await confirm.tap();
	await expect(box(page)).toHaveCount(0);
	await expect(
		picks.getByRole('checkbox', { name: 'High Noon', includeHidden: true })
	).toBeChecked();
});

test('a rule pasted in Custom is turned on, and the script stays', async ({ page }) => {
	await page.goto('/new');
	await chooseCustom(page);
	await paste(page, JSON.stringify(rule));
	await expect(page.getByTestId('modes-and-rules')).toContainText('High Noon');
	await expect(list(page)).toContainText('No scripts');
});

test('a game imported in the Library opens there', async ({ page }) => {
	await page.goto('/library');
	await page.getByRole('button', { name: 'Import', exact: true }).tap();
	await box(page).getByTestId('import-text').fill(JSON.stringify(tumbleweed()));
	await box(page).getByRole('button', { name: 'Confirm' }).tap();
	await expect(
		page
			.getByRole('dialog', { name: 'Tumbleweed' })
			.or(page.getByRole('region', { name: 'Tumbleweed' }))
	).toBeVisible();
});

test('a game pasted in Custom is the game New game plays', async ({ page }) => {
	await page.goto('/new');
	await chooseCustom(page);
	await paste(page, JSON.stringify(tumbleweed()));
	await expect(page.getByTestId('new-game-game')).toHaveText('Tumbleweed (Custom)');
});
