import { openTab, expectOnGrim } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { chooseRulesOnSetup, pickScript, toBoard } from './new-game.ts';
import { addSpecialRules } from './special-rules.ts';

// The app's special rules are in the Workshop (Trevor, 2026-12-23); these play them.
test.beforeEach(({ page }) => addSpecialRules(page));

// The game mode and special rules sit under Jinxes on every copy of the script (Trevor,
// 2026-10-24): the board's Script sheet and the players' phones. Stowed
// Away's text is our wording of its author's rule (https://beardytas.com/garden-of-djinn/stowed-away/).
const STOWED_AWAY = 'Up to 2 Travellers may be in the bag';

const section = (scope: Page | ReturnType<Page['getByRole']>) =>
	scope.getByRole('button', { name: /^Game mode and special rules/ });

async function startWithStowedAway(page: Page) {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	const preview = page.getByTestId('script-preview');
	// Standard with no rules lists none, and has no section for them; nor Jinxes with none
	// (Trevor, 2026-11-03).
	await expect(preview.getByRole('button', { name: 'Jinxes' })).toHaveCount(0);
	await expect(section(preview)).toHaveCount(0);
	await page.getByRole('button', { name: 'Create game' }).tap();
	// Chosen on Character selection since 2026-10-29 (Trevor).
	await chooseRulesOnSetup(page, 'Stowed Away');
	await toBoard(page);
}

test("the board's Script sheet lists the game's special rules under Jinxes", async ({ page }) => {
	await startWithStowedAway(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'Trouble Brewing' });
	await expect(section(sheet)).toHaveAttribute('aria-expanded', 'true');
	await expect(sheet.getByTestId('sheet-rule')).toContainText('Stowed Away');
	await expect(sheet.getByTestId('sheet-rule')).toContainText(STOWED_AWAY);
});

test("a phone in the room sees the game's special rules on its script", async ({
	page,
	browser
}, testInfo) => {
	await startWithStowedAway(page);
	await page.goto(`${new URL(page.url()).pathname}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	// A phone with no seat lands on its Grim to pick one (Trevor, 2026-11-16).
	await expectOnGrim(phone);
	await openTab(phone, 'Script');
	const script = phone.getByRole('tabpanel', { name: 'Script' });
	await expect(script.getByTestId('sheet-rule')).toContainText('Stowed Away');
	await expect(script.getByTestId('sheet-rule')).toContainText(STOWED_AWAY);
	// How to win is on top of it, as on New game's preview (Trevor, 2026-12-23).
	const win = script.getByTestId('how-to-win');
	await expect(win).toBeInViewport();
	await expect(win).toContainText('Good');
	await expect(win).toContainText('Evil');
	await phoneContext.close();
});

// Trevor, 2026-10-29: "what about special rules or game modes?" on the printed sheet: on the
// back by default, or the front, each by its own switch.
test("the printed sheet carries the game's special rules, on the back by default", async ({
	page
}) => {
	await startWithStowedAway(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'Trouble Brewing' });
	await sheet.getByRole('button', { name: 'Print script' }).tap();
	await page
		.getByRole('dialog', { name: 'Print script' })
		.getByRole('button', { name: /^Print .* Sheet$/ })
		.tap();
	const screen = page.getByRole('dialog', { name: /^Print .* Sheet$/ });
	const preview = screen.getByTestId('print-preview');
	await expect(preview.locator('.back').getByTestId('sheet-rule')).toContainText('Stowed Away');
	await expect(preview.locator('.front').getByTestId('sheet-rule')).toHaveCount(0);
	const fields = screen.getByTestId('print-settings');
	const switches = fields.getByRole('checkbox', {
		name: 'Game mode and special rules',
		includeHidden: true
	});
	await expect(switches.first()).toBeEnabled();
	await fields.getByText('Game mode and special rules', { exact: true }).first().tap();
	await expect(preview.locator('.front').getByTestId('sheet-rule')).toContainText('Stowed Away');
});
