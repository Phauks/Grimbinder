import { leaveBuildersOnClocktower } from './clocktower-builders.ts';
import { libraryItem, openImport } from './library-actions.ts';
import { readFileSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';
import {
	chooseCollection,
	chooseCustom,
	modesAndRules,
	openModesAndRules,
	pickScript,
	toBoard
} from './new-game.ts';

test.beforeEach(({ page }) => leaveBuildersOnClocktower(page));

// A script's own rules (`_meta.bootlegger`) show on the Bootlegger, and a new game starts with
// the script's Fabled and Loric in play (Trevor, 2026-10-18). The World Cup 2025 scripts carry
// their rule this way (https://botc-script-viewer.sthom.kiwi/wc25/); the rule below is made up.

const RULE = 'One seat stays empty and the Storyteller plays it.';

test("a script's rules show on the Bootlegger, and its Fabled and Loric start in play", async ({
	page
}) => {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste
		.getByLabel('Link or JSON')
		.fill(
			JSON.stringify([
				{ id: '_meta', name: 'Empty Chair', bootlegger: [RULE] },
				'chef',
				'empath',
				'imp',
				'ferryman'
			])
		);
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Empty Chair')).toBeVisible();
	// The players' copy lists the Bootlegger with the rule, though the script doesn't list it.
	await expect(page.getByText(RULE)).toBeVisible();

	await page.goto('/new');
	await pickScript(page, 'Empty Chair');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	const rules = page.getByRole('list', { name: 'Fabled and Loric' });
	await expect(rules.getByRole('button', { name: 'Ferryman' })).toBeVisible();
	const bootlegger = rules.getByRole('button', { name: 'Bootlegger' });
	await expect(bootlegger).toBeVisible();
	await bootlegger.tap();
	await expect(page.getByRole('dialog', { name: 'Bootlegger' })).toContainText(RULE);
});

// Rules inside a script go on with it (Trevor, 2026-12-22, picked "On with the script"): Modes and
// rules lists them under From this script, where each can be switched off.
const botc = JSON.parse(
	readFileSync(new URL('../src/lib/core/data/ruleset/botc.json', import.meta.url), 'utf8')
) as { version: number };
const HIGH_NOON = {
	kind: 'special-rule',
	format: 2,
	id: 'high-noon',
	name: 'High Noon',
	games: [{ id: 'botc', version: botc.version }],
	sources: [],
	setup: { text: ['On day 3, everyone must nominate.'] }
};
const DRY_GULCH = [
	{ id: '_meta', name: 'Dry Gulch', bootlegger: [RULE], specialRules: [HIGH_NOON] },
	...['washerwoman', 'chef', 'empath', 'monk', 'drunk', 'poisoner', 'imp']
];
const fromScript = (dialog: Locator) => dialog.getByTestId('script-rules');
const ruleSwitch = (dialog: Locator, name: string) =>
	fromScript(dialog).getByRole('checkbox', { name, includeHidden: true });
const close = (dialog: Locator) => dialog.getByRole('button', { name: 'Close' }).tap();

test('a script brings its rules on, and each can be switched off and on again', async ({
	page
}) => {
	await page.goto('/new');
	await chooseCustom(page);
	await page.getByTestId('script-import').fill(JSON.stringify(DRY_GULCH));
	await page.getByTestId('script-import').press('Enter');
	const button = modesAndRules(page);
	await expect(button).toHaveText('Script rules, High Noon 2');
	const preview = page.getByTestId('script-preview');
	await expect(preview).toContainText(RULE);

	let dialog = await openModesAndRules(page);
	await expect(ruleSwitch(dialog, 'High Noon')).toBeChecked();
	await fromScript(dialog).getByText('Script rules', { exact: true }).tap();
	await expect(ruleSwitch(dialog, 'Script rules')).not.toBeChecked();
	await close(dialog);
	await expect(button).toHaveText('High Noon 1');
	await expect(preview).not.toContainText(RULE);
	await expect(preview).toContainText('On day 3, everyone must nominate.');

	// Another script has none of them; this one comes back as it was left.
	await chooseCollection(page, 'Starter');
	await expect(button).toHaveText('Standard 0');
	await chooseCustom(page);
	await expect(button).toHaveText('High Noon 1');

	await page.getByRole('button', { name: 'Create game' }).tap();
	const rules = page.getByTestId('setup-special-rules');
	await expect(rules).toHaveText('Special rules 1');
	await rules.tap();
	dialog = page.getByRole('dialog', { name: 'Special rules' });
	await expect(ruleSwitch(dialog, 'High Noon')).toBeChecked();
	await expect(ruleSwitch(dialog, 'Script rules')).not.toBeChecked();
	await fromScript(dialog).getByText('Script rules', { exact: true }).tap();
	await fromScript(dialog).getByText('High Noon', { exact: true }).tap();
	await close(dialog);
	await expect(rules).toHaveText('Special rules 1');

	// Back brings New game back as Character selection left it.
	await page.locator('.setup-nav [data-way-back]').filter({ visible: true }).first().tap();
	await expect(button).toHaveText('Script rules 1');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const bootlegger = page
		.getByRole('list', { name: 'Fabled and Loric' })
		.getByRole('button', { name: 'Bootlegger' });
	await bootlegger.tap();
	const info = page.getByRole('dialog', { name: 'Bootlegger' });
	await expect(info).toContainText(RULE);
	await expect(info).not.toContainText('everyone must nominate');
});

test('Script builder puts rules on a script, and New game has them on', async ({ page }) => {
	await page.goto('/build-script');
	await page.getByRole('textbox', { name: 'Name' }).fill('Ruled Gulch');
	for (const name of ['Chef', 'Imp'])
		await page.locator('[aria-pressed]').filter({ hasText: name }).first().tap();
	const button = page.getByTestId('builder-rules');
	await button.tap();
	const dialog = page.getByRole('dialog', { name: 'Special rules' });
	await dialog.getByTestId('builder-rules-text').fill(RULE);
	await dialog.getByRole('button', { name: 'Import' }).tap();
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await box.getByLabel('Link or JSON').fill(JSON.stringify(HIGH_NOON));
	await box.getByRole('button', { name: 'Confirm' }).tap();
	await expect(
		dialog
			.getByTestId('special-rules')
			.getByRole('checkbox', { name: 'High Noon', includeHidden: true })
	).toBeChecked();
	await close(dialog);
	await expect(button).toHaveText('2');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	await page.goto('/new');
	await pickScript(page, 'Ruled Gulch');
	await expect(modesAndRules(page)).toHaveText('Script rules, High Noon 2');
});

// Trevor (2026-12-23) picked "Workshop only, once published" for the app's own special rules.
test('with no special rules, Modes and rules says No special rules and finds them in the Workshop', async ({
	page
}) => {
	await page.goto('/new');
	const dialog = await openModesAndRules(page);
	await expect(dialog.getByTestId('special-rules')).toHaveText('No special rules');
	// The game modes' list has its own, above.
	await dialog.getByRole('button', { name: 'Find in Workshop' }).last().tap();
	await expect(page).toHaveURL(/\/scripts#kind=special-rule$/);
	await expect(page.getByRole('combobox', { name: 'Kind' })).toContainText('Special rules');
});

// Trevor (2026-12-25): "Game modes should be their own workshop item".
test('with no game modes added, Modes and rules says No modes and finds them in the Workshop', async ({
	page
}) => {
	await page.goto('/new');
	const dialog = await openModesAndRules(page);
	await expect(dialog.getByTestId('game-modes')).toHaveText('No modes');
	await dialog.getByRole('button', { name: 'Find in Workshop' }).first().tap();
	await expect(page).toHaveURL(/\/scripts#kind=game-mode$/);
	await expect(page.getByRole('combobox', { name: 'Kind' })).toContainText('Game modes');
});
