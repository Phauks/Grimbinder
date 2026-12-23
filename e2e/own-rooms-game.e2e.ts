import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import twoRooms from '../src/lib/core/data/ruleset/two-rooms.json' with { type: 'json' };
import { chooseGame } from './new-game.ts';

/**
 * A game of two rooms someone made (Trevor, 2026-12-22, the plan for every game in one format):
 * its file goes in the Library, New game lists it, and phones that have no copy of the file play
 * it in a room, with its own cards, sides and rounds.
 */
const { alignments, types, setup, rooms } = twoRooms;
const FILE = {
	kind: 'game',
	format: 2,
	id: 'upstairs-downstairs',
	name: 'Upstairs, Downstairs',
	version: 1,
	sources: [],
	game: {
		alignments: alignments.map((side) =>
			side.id === 'red' ? { ...side, name: 'Cellar crew', winLine: 'Cellar crew win' } : side
		),
		types: types.map((type) => ({ ...type, one: `Harbour ${type.one}` })),
		// One short round, for a table of four.
		setup: { ...setup, min: 4 },
		rooms: { meet: rooms.meet, plans: [{ seconds: [10], hostages: [{ from: 4, each: [1] }] }] }
	}
};

async function join(phone: Page, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId('two-rooms-lobby')).toContainText(name);
}

async function phoneJoins(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/two-rooms/${FILE.id}#${code}$`));
	await expect(phone.getByRole('heading', { name: FILE.name })).toBeVisible();
	await join(phone, name);
	return phone;
}

test('phones with no copy of a game of two rooms play it by its file', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: `${FILE.id}.json`,
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(FILE))
	});
	const pane = page.getByRole('dialog', { name: FILE.name });
	await expect(pane.getByTestId('library-mode')).toBeVisible();
	// The Game designer has no settings for a game like this yet.
	await expect(
		pane.getByRole('button', { name: `Edit ${FILE.name} in the Game designer` })
	).toBeDisabled();

	await page.goto('/new');
	await chooseGame(page, `${FILE.name} (Custom)`);
	await page.getByTestId('table-game-create').tap();
	await expect(page).toHaveURL(new RegExp(`/two-rooms/${FILE.id}$`));
	await expect(page.getByTestId('two-rooms-code')).toHaveText(/^\d{3} \d{3}$/);
	await join(page, 'Alex');
	const code = (await page.getByTestId('two-rooms-code').textContent())!.replace(/\s/g, '');
	const names = ['Alex', 'Bea', 'Cal', 'Dee'];
	const phones = [page];
	for (const name of names.slice(1)) phones.push(await phoneJoins(browser, testInfo, code, name));
	await expect(page.getByTestId('two-rooms-lobby')).toContainText('Dee');
	await expect(page.getByText('Harbour Survivor')).toBeVisible();
	await expect(page.getByTestId('two-rooms-rounds')).toContainText('1 round');
	await expect(page.getByRole('textbox', { name: 'Round 1' })).toHaveValue('0:10');
	await page.getByRole('button', { name: 'Create game' }).tap();

	// Two to a room: the first to look names the other as leader, who then sends them.
	for (const phone of phones) {
		await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'ready');
		await expect(phone.locator('[data-testid^="table-seat-"]')).toHaveCount(2);
	}
	const leaders: Page[] = [];
	const paired = new Set<string>();
	for (const [i, phone] of phones.entries()) {
		if (paired.has(names[i])) continue;
		const other = phone.locator('[data-testid^="table-seat-"]').filter({ hasNotText: names[i] });
		const seat = (await other.textContent())!;
		const mate = names.findIndex((name) => seat.includes(name));
		await other.tap();
		await expect(phone.getByText('Leader', { exact: true })).toBeVisible();
		leaders.push(phones[mate]);
		paired.add(names[mate]);
	}
	expect(leaders).toHaveLength(2);
	await page.getByRole('button', { name: 'Start round 1' }).tap();
	for (const phone of leaders) {
		await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'pick', {
			timeout: 30_000
		});
		await phone.locator('[data-testid^="table-seat-"]:enabled').first().tap();
	}
	for (const phone of leaders) await phone.getByRole('button', { name: 'Send hostages' }).tap();
	for (const phone of leaders) await phone.getByRole('button', { name: 'Hostages swapped' }).tap();

	for (const phone of phones) {
		await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'done');
		await expect(phone.getByTestId('two-rooms-winner')).toHaveText(
			/^(Blue team wins|Cellar crew win)$/
		);
		await expect(phone.getByTestId('two-rooms-results')).toContainText('Harbour President');
	}
});

test('a game of two rooms this device has no file for says so', async ({ page }) => {
	await page.goto('/two-rooms/upstairs-downstairs');
	await expect(page.getByTestId('two-rooms-missing')).toBeVisible();
});
