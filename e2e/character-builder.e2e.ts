import { libraryItem } from './library-actions.ts';
import { expect, test } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { pickOption } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { openTab } from './tabs.ts';
import { expectPageAction, pageAction } from './page-actions.ts';

// The Character builder in Prepare (Trevor, 2026-10-17): make a homebrew character, save it on
// the device, find it in the Library, and put it on a script with the Script builder.

/** A name a new character is given (Trevor, 2026-11-12): two word parts, such as Mothbinder. */
const GIVEN_NAME = /^[A-Z][a-z]+$/;

test('makes a character, saves it, and puts it on a script', async ({ page }) => {
	await page.goto('/character-builder');
	await pickOption(page, page.getByTestId('character-game'), 'Last Orders');
	await expect(page.getByRole('heading', { name: 'Character builder', level: 1 })).toBeVisible();
	const save = page.getByRole('button', { name: 'Save', exact: true });
	await expect(save).toBeDisabled();
	// A new character starts with a name of its own, so new ones never share a name or an id.
	await expect(page.getByTestId('character-name')).toHaveValue(GIVEN_NAME);
	// A blank form has done nothing wrong yet (Trevor, 2026-12-31).
	await expect(page.getByRole('status', { name: 'Before you can save' })).toHaveText('');

	await page.getByTestId('character-name').fill('Lamp Polisher');
	await expect(page.getByRole('status', { name: 'Before you can save' })).toHaveText(
		'Give it an ability.'
	);
	// Setup text the app can't apply can't be saved: a setup change does what it says.
	await page
		.getByTestId('character-ability')
		.fill('Each night, learn something. [Swap two players]');
	await expect(page.getByRole('status', { name: 'Before you can save' })).toHaveText(
		"We don't understand the setup text “Swap two players”. Use “Add a setup change” instead."
	);
	await expect(save).toBeDisabled();
	await page.getByTestId('character-ability').fill('Each night, learn something. [+1 Outcast]');
	await page.getByRole('combobox', { name: 'Character type' }).tap();
	await page.getByRole('option', { name: 'Henchman', exact: true }).tap();
	// Bracketed text changes setup unless switched off.
	await expect(
		page.getByRole('checkbox', { name: 'Changes setup', includeHidden: true })
	).toBeChecked();
	await page.getByTestId('reminders').getByRole('button', { name: 'Add a reminder' }).tap();
	await page.getByRole('textbox', { name: 'Reminder 1' }).first().fill('Lit');
	await expect(page.getByTestId('preview')).toContainText('Lit');

	await save.tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	// The draft stays on the device.
	await page.reload();
	await expect(page.getByTestId('character-name')).toHaveValue('Lamp Polisher');
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Add to Script builder' }).tap();
	await expect(page.getByRole('button', { name: 'In Script builder' })).toBeDisabled();
	await page.goto('/script-builder');
	await expect(page.getByTestId('count-minion')).toHaveText('1');
	await expect(page.getByTestId('homebrew-count')).toHaveText('1');

	await page.goto('/library');
	const lamp = page.getByTestId('library-table').getByRole('button', { name: /^Lamp Polisher/ });
	await lamp.tap();
	await libraryItem(page, 'Lamp Polisher').getByRole('button', { name: 'Edit', exact: true }).tap();
	await expect(
		page.getByRole('dialog', { name: 'Edit character' }).getByTestId('character-name')
	).toHaveValue('Lamp Polisher');
});

test('the Script builder lists saved characters under My characters', async ({ page }) => {
	await page.goto('/character-builder');
	await page.getByTestId('character-name').fill('Bell Ringer');
	await page.getByTestId('character-ability').fill('You start knowing a bell.');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();

	await page.goto('/script-builder');
	await page.getByRole('combobox', { name: 'Characters from' }).tap();
	await page.getByRole('option', { name: 'My characters', exact: true }).tap();
	await page
		.getByTestId('character-picker')
		.getByRole('button', { name: 'Bell Ringer', exact: true })
		.tap();
	await expect(page.getByTestId('count-townsfolk')).toHaveText('1');
});

// Abilities from standard parts (Trevor, 2026-10-18): its opening, then setup
// changes built clause by clause, including a linked character as the Bell Ringer needs the Cattle Baron.
test('an ability is built from its opening and setup changes', async ({ page }) => {
	await page.goto('/character-builder');
	await pickOption(page, page.getByTestId('character-game'), 'Last Orders');
	await page.getByTestId('character-name').fill('Herald');
	const ability = page.getByTestId('character-ability');
	await ability.fill('choose a player: they learn something.');

	await page.getByRole('combobox', { name: 'Opens with' }).tap();
	await page.getByRole('option', { name: 'Nights 2+', exact: true }).tap();
	await expect(ability).toHaveValue('Nights 2+: Select 1 player. They learn something.');

	const parts = page.getByTestId('setup-parts');
	await expect(parts).toContainText('No setup changes');
	const add = page.getByRole('button', { name: 'Add a setup change' });
	await add.tap();
	let dialog = page.getByRole('dialog', { name: 'Add a setup change' });
	await pickNumber(dialog, 'Number', 2);
	await expect(dialog.getByTestId('setup-part-preview')).toHaveText('[+2 Outcasts]');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ability).toHaveValue(
		'Nights 2+: Select 1 player. They learn something. [+2 Outcasts]'
	);

	await add.tap();
	dialog = page.getByRole('dialog', { name: 'Add a setup change' });
	await dialog.getByRole('combobox', { name: 'Change' }).tap();
	await page.getByRole('option', { name: 'Another character in play', exact: true }).tap();
	// The character list opens straight away: the change needs one.
	const picker = page.getByRole('dialog', { name: 'Choose a character' });
	await picker.getByRole('button', { name: 'Cattle Baron', exact: true }).tap();
	await expect(dialog.getByTestId('setup-part-preview')).toHaveText('[+the Cattle Baron]');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ability).toHaveValue(
		'Nights 2+: Select 1 player. They learn something. [+2 Outcasts. +the Cattle Baron]'
	);
	await expect(
		page.getByRole('checkbox', { name: 'Changes setup', includeHidden: true })
	).toBeChecked();

	// A setup change is changed in the same dialog, from its row's menu.
	await parts.getByRole('button', { name: '+2 Outcasts options' }).tap();
	await page.getByRole('menuitem', { name: 'Change' }).tap();
	dialog = page.getByRole('dialog', { name: 'Edit setup change' });
	await expect(dialog.getByTestId('setup-part-preview')).toHaveText('[+2 Outcasts]');
	await dialog.getByRole('combobox', { name: 'Second number', exact: true }).tap();
	await page.getByRole('option', { name: 'Either (or)', exact: true }).tap();
	await pickNumber(dialog, 'Second number value', -1);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ability).toHaveValue(
		'Nights 2+: Select 1 player. They learn something. [+2 or -1 Outcasts. +the Cattle Baron]'
	);

	await parts.getByRole('button', { name: '+2 or -1 Outcasts options' }).tap();
	await page.getByRole('menuitem', { name: 'Remove' }).tap();
	await expect(ability).toHaveValue(
		'Nights 2+: Select 1 player. They learn something. [+the Cattle Baron]'
	);
});

// Trevor, 2026-12-16: the setup change dialog "has fields you cannot change", and the builder
// was "not reactive enough". Each change shows only its own controls, and Changes setup follows
// the setup changes again once they change.
test('a setup change shows only its own controls, and Changes setup follows it', async ({
	page
}) => {
	await page.goto('/character-builder');
	await page.getByTestId('character-name').fill('Herald');
	const changes = page.getByRole('checkbox', { name: 'Changes setup', includeHidden: true });
	// Switched on by hand, then back off: it follows the ability, which has no setup.
	await page.getByText('Changes setup', { exact: true }).tap();
	await expect(changes).toBeChecked();
	await page.getByText('Changes setup', { exact: true }).tap();
	await expect(changes).not.toBeChecked();

	await page.getByRole('button', { name: 'Add a setup change' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Add a setup change' });
	await expect(dialog.getByRole('combobox', { name: 'Character type' })).toBeEnabled();
	await expect(dialog.getByRole('button', { name: 'Choose a character' })).toHaveCount(0);

	await dialog.getByRole('combobox', { name: 'Change' }).tap();
	await page.getByRole('option', { name: 'None of a type', exact: true }).tap();
	await expect(dialog.getByRole('combobox', { name: 'Number' })).toHaveCount(0);
	await expect(dialog.getByTestId('setup-part-preview')).toHaveText('[No Outcast]');

	await dialog.getByRole('combobox', { name: 'Change' }).tap();
	await page.getByRole('option', { name: 'More of this character', exact: true }).tap();
	await expect(dialog.getByRole('combobox', { name: 'Character type' })).toHaveCount(0);
	await pickNumber(dialog, 'Up to', 2);
	await expect(dialog.getByTestId('setup-part-preview')).toHaveText('[+1 to +2 Heralds]');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();

	await expect(page.getByTestId('character-ability')).toHaveValue('[+1 to +2 Heralds]');
	await expect(changes).toBeChecked();
	// Off by hand stays off while the setup is the same, and comes back on when it changes.
	await page.getByText('Changes setup', { exact: true }).tap();
	await expect(changes).not.toBeChecked();
	await page.getByRole('button', { name: 'Add a setup change' }).tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(changes).toBeChecked();
});

// One trash in the header's ⋯ (Trevor, 2026-10-18: "two delete buttons"): it clears an unsaved
// character, and deletes the saved one once there is one.
test('one trash item clears a new character and deletes a saved one', async ({ page }) => {
	await page.goto('/character-builder');
	const trash = /^(Clear the character|Delete saved character)$/;
	const countTrash = async () => {
		const items = page.getByRole('menuitem', { name: trash });
		await pageAction(page, trash);
		const count = await items.count();
		await page.keyboard.press('Escape');
		// Closed before the next look, so a closing menu isn't taken for an open one.
		await expect(items).toHaveCount(0);
		return count;
	};
	expect(await countTrash()).toBe(1);
	await expectPageAction(page, 'Clear the character', false);

	await page.getByTestId('character-name').fill('Candle Snuffer');
	await page.getByTestId('character-ability').fill('You start knowing a candle.');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	expect(await countTrash()).toBe(1);
	await (await pageAction(page, 'Delete saved character')).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();

	await (await pageAction(page, 'Clear the character')).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('character-name')).toHaveValue(GIVEN_NAME);
	await expectPageAction(page, 'Clear the character', false);
});

// The clauses abilities use most, after the opening (Trevor, 2026-10-18): who is chosen and what
// then happens; typed text around them stays.
test('an ability gets who it chooses and what happens from drop-downs', async ({ page }) => {
	await page.goto('/character-builder');
	const ability = page.getByTestId('character-ability');
	await ability.fill('Nights 2+: Learn a number.');
	await expect(page.getByRole('combobox', { name: 'Then' })).toContainText('Learn');

	const chooses = page.getByRole('combobox', { name: 'Chooses' });
	const howMany = page.getByRole('combobox', { name: 'How many' });
	const rounded = page.getByRole('combobox', { name: 'Rounded' });
	const notSelf = page.getByRole('checkbox', {
		name: 'Can’t choose themselves',
		includeHidden: true
	});
	// Always there, and usable once it chooses someone.
	await expect(howMany).toBeDisabled();
	await expect(rounded).toBeDisabled();
	await pickOption(page, chooses, 'Players');
	await page.getByText('Can’t choose themselves', { exact: true }).tap();
	await expect(ability).toHaveValue('Nights 2+: Select 1 other player. Learn a number.');

	await page.getByRole('combobox', { name: 'Then' }).tap();
	await page.getByRole('option', { name: 'They are poisoned', exact: true }).tap();
	await expect(ability).toHaveValue(
		'Nights 2+: Select 1 other player. They are poisoned a number.'
	);

	// Any number or a share of the players, rounded up unless changed (Trevor, 2026-12-23).
	await ability.fill('Nights 2+: Select 1 living player. They are drunk.');
	await expect(chooses).toHaveText('Alive players');
	await expect(notSelf).not.toBeChecked();
	await pickOption(page, howMany, '5');
	await expect(ability).toHaveValue('Nights 2+: Select 5 living players. They are drunk.');
	await expect(rounded).toBeDisabled();
	await pickOption(page, howMany, 'Half');
	await expect(ability).toHaveValue(
		'Nights 2+: Select half the living players (rounded up). They are drunk.'
	);
	await pickOption(page, rounded, 'Down');
	await expect(ability).toHaveValue(
		'Nights 2+: Select half the living players (rounded down). They are drunk.'
	);
	// Its rules say so too, for the night step's reminders.
	await expect(page.getByRole('tab', { name: 'Rules · 1' })).toBeVisible();
	await pickOption(page, chooses, 'None of these');
	await expect(ability).toHaveValue('Nights 2+: They are drunk.');
	await expect(page.getByRole('tab', { name: 'Rules · 0' })).toBeVisible();
});

// Character collections from the builder (Trevor, 2026-10-18: "in character builder, allow
// assigning to character collection"): the Library's own collections, shown once saved.
test('a saved character goes into a new character collection', async ({ page }) => {
	await page.goto('/character-builder');
	const collections = page.getByRole('combobox', { name: 'Character collections' });
	await expect(collections).toBeDisabled();
	await expect(collections).toContainText('None');

	await page.getByTestId('character-name').fill('Lantern Keeper');
	await page.getByTestId('character-ability').fill('You start knowing a lantern.');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(collections).toBeEnabled();

	await collections.tap();
	await page.getByRole('option', { name: 'New collection', exact: true }).tap();
	const naming = page.getByRole('dialog', { name: 'New collection' });
	await naming.getByRole('textbox').fill('Lights');
	await naming.getByRole('textbox').press('Enter');
	await expect(collections).toContainText('Lights');

	// Unticking takes it out again.
	await collections.tap();
	await page.getByRole('option', { name: 'Lights', exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(collections).toContainText('None');
});

// The Character builder over the Script builder (Trevor, 2026-10-18: "open that page as a
// modal so we don't move away"): a new character goes on the script, an edit replaces it, and
// Cancel asks before throwing changes away.
test('the Script builder builds and edits a character without leaving', async ({ page }) => {
	await page.goto('/script-builder');
	// In the header's ⋯ with Save (Trevor, 2026-10-18 and 2026-12-18), not a line in the builder.
	await (await pageAction(page, 'New character')).tap();
	let builder = page.getByRole('dialog', { name: 'New character' });
	await expect(builder.getByTestId('character-name')).toHaveValue(GIVEN_NAME);
	await builder.getByTestId('character-name').fill('Moth Keeper');
	await builder.getByTestId('character-ability').fill('You start knowing a moth.');
	await builder.getByRole('button', { name: 'Confirm' }).tap();
	await expect(builder).toBeHidden();
	await expect(page).toHaveURL(/\/script-builder$/);
	await expect(page.getByTestId('homebrew-count')).toHaveText('1');
	await expect(page.getByTestId('count-townsfolk')).toHaveText('1');

	await page.getByRole('button', { name: 'Edit Moth Keeper' }).tap();
	builder = page.getByRole('dialog', { name: 'Edit character' });
	await expect(builder.getByTestId('character-name')).toHaveValue('Moth Keeper');
	await builder.getByTestId('character-name').fill('Moth Warden');
	await builder.getByRole('button', { name: 'Cancel' }).tap();
	const discard = page.getByRole('alertdialog', { name: 'Discard changes?' });
	await discard.getByRole('button', { name: 'Cancel' }).tap();
	await expect(builder.getByTestId('character-name')).toHaveValue('Moth Warden');
	// Escape asks the same question, and the builder stays open.
	await page.keyboard.press('Escape');
	await discard.getByRole('button', { name: 'Cancel' }).tap();
	await expect(builder.getByTestId('character-name')).toHaveValue('Moth Warden');
	await builder.getByRole('button', { name: 'Confirm' }).tap();
	await expect(builder).toBeHidden();
	await expect(page.getByRole('button', { name: 'Edit Moth Warden' })).toBeVisible();
	await expect(page.getByTestId('homebrew-count')).toHaveText('1');

	// The page's own draft is untouched.
	await page.goto('/character-builder');
	await expect(page.getByTestId('character-name')).toHaveValue(GIVEN_NAME);
});

// Like the Script builder (Trevor, 2026-10-18): Save sits in the header, and Download shows
// the character's JSON first, with Copy and Download.
test('Save is in the header and Download shows the JSON first', async ({ page }) => {
	await page.goto('/character-builder');
	await page.getByTestId('character-name').fill('Wick Trimmer');
	await page.getByTestId('character-ability').fill('You start knowing a wick.');
	await page.getByRole('main').getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	await (await pageAction(page, 'Download character JSON')).tap();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByTestId('builder-json')).toContainText('Wick Trimmer');
	await expect(dialog.getByRole('button', { name: 'Copy JSON' })).toBeVisible();
	const download = page.waitForEvent('download');
	await dialog.getByRole('button', { name: 'Download character JSON' }).tap();
	expect((await download).suggestedFilename()).toBe('wick-trimmer.json');
});

// Where a custom character wakes (M59, Trevor 2026-11-06: mockup C): the night's stages in
// order; the open one shows its characters with this one in its place.
test('picks where a character wakes from the night stages', async ({ page }) => {
	await page.goto('/character-builder');
	await page.getByTestId('character-name').fill('Night Guard');
	await page
		.getByTestId('character-ability')
		.fill('Nights 2+: Select 1 other player. The Beast cannot kill them tonight.');
	// The night has its own tab (M82).
	await openTab(page, 'Night');
	const other = page.getByTestId('night-place-other');
	const stage = (name: string) => other.getByRole('button', { name: new RegExp(`^${name}`) });
	// It doesn't wake without night text.
	await expect(stage('Henchmen')).toBeDisabled();
	// Henchman info and Beast info are each one row: the step and the stage that adds to it.
	const first = page.getByTestId('night-place-first');
	await expect(first.getByText('Henchman info', { exact: true })).toHaveCount(1);
	await expect(first.getByText('Beast info', { exact: true })).toHaveCount(1);
	await expect(first.getByText('Dusk', { exact: true })).toHaveCount(1);

	await page.getByRole('textbox', { name: 'Other nights text' }).fill('Wake the Night Guard.');
	// Placed from its ability until a place is picked.
	await expect(stage('Poison and protection')).toHaveAttribute('aria-expanded', 'true');

	// Another stage opens in a sheet.
	await stage('Henchmen').tap();
	const sheet = page.getByRole('dialog', { name: 'Henchmen' });
	await sheet.getByRole('button', { name: 'Start of the stage' }).tap();
	await expect(sheet).toBeHidden();
	await expect(stage('Henchmen')).toHaveAttribute('aria-expanded', 'true');
	await expect(stage('Poison and protection')).toHaveAttribute('aria-expanded', 'false');
	const steps = other.locator('ol ol > li');
	await expect(steps.first()).toContainText('Night Guard');

	// Tapping a character in the open stage puts it right after that one.
	const second = steps.nth(1);
	const name = (await second.innerText()).trim();
	await second.getByRole('button').tap();
	await expect(steps.nth(1)).toContainText('Night Guard');
	await expect(steps.first()).toContainText(name);

	// It is saved with the character.
	await page.reload();
	await openTab(page, 'Night');
	await expect(stage('Henchmen')).toHaveAttribute('aria-expanded', 'true');
	await (await pageAction(page, 'Download character JSON')).tap();
	await expect(page.getByRole('dialog').getByTestId('builder-json')).toContainText('"minions"');
});

// A Rules section (M62, Trevor picked "Add a rule", 2026-11-09): rules are added one at a time,
// found by name or under their group's tab (M80), and filled in with fields made for each rule, or written as rules text, each
// checked as a script would load it; a row's ⋯ changes or removes it.
test('rules are added, changed and removed one at a time', async ({ page }) => {
	await page.goto('/character-builder');
	await page.getByTestId('character-name').fill('Lampkeeper');
	await page.getByTestId('character-ability').fill('Each night*, choose a player: they can’t die.');
	await page.getByTestId('reminders').getByRole('button', { name: 'Add a reminder' }).tap();
	await page.getByRole('textbox', { name: 'Reminder 1' }).first().fill('Lit');

	// The rules have their own tab, which counts them (M82).
	const rulesTab = page.getByRole('tab', { name: /^Rules/ });
	await expect(rulesTab).toHaveText('Rules · 0');
	await rulesTab.tap();
	const rules = page.getByTestId('rules');
	await expect(rules).toHaveText('No rules');

	// A rule with one reminder: its value is picked from the character's own reminders.
	await page.getByTestId('add-rule').tap();
	let dialog = page.getByRole('dialog', { name: 'Add a rule' });
	// Each group's tab lists its rules; Curses is about abilities, not the night.
	await openTab(page, 'Night');
	await expect(dialog.getByRole('tabpanel', { name: 'Night' })).not.toContainText('Curses');
	await openTab(page, 'Abilities');
	await dialog.getByRole('button', { name: /^Curses/ }).tap();
	await expect(dialog.getByRole('combobox', { name: 'Curses' })).toHaveText(/Lit/);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(rules).toContainText('Curses');
	await expect(rules).toContainText('Lit');

	// A rule with several settings gets a field for each, checked as they are filled in.
	await page.getByTestId('add-rule').tap();
	dialog = page.getByRole('dialog', { name: 'Add a rule' });
	// The search finds a rule by any words of its name or description, in every group; a rule
	// the character has already is not offered again.
	const search = dialog.getByRole('searchbox', { name: 'Find a rule' });
	await search.fill('curse');
	await expect(dialog.getByTestId('rule-list')).toHaveText('No matches');
	await search.fill('kill');
	await dialog.getByRole('button', { name: /^Kills/ }).tap();
	// The picked rule's row goes back to finding another.
	await dialog.getByRole('button', { name: 'Pick another rule instead of Kills' }).tap();
	await search.fill('protect');
	await dialog.getByRole('button', { name: /^Protects/ }).tap();
	const confirm = dialog.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await dialog.getByRole('combobox', { name: 'Who' }).tap();
	await page.getByRole('option', { name: 'The player with its reminder', exact: true }).tap();
	await dialog.getByRole('combobox', { name: 'Reminder', exact: true }).tap();
	await page.getByRole('option', { name: 'Lit', exact: true }).tap();
	await dialog.getByRole('combobox', { name: 'Against' }).tap();
	await page.getByRole('option', { name: 'Any death', exact: true }).tap();
	await dialog
		.getByRole('checkbox', { name: 'Only tonight', includeHidden: true })
		.check({ force: true });
	await expect(dialog.getByTestId('rule-problems')).toHaveText('');
	await confirm.tap();
	await expect(rules).toContainText(
		'Who The player with its reminder · Reminder Lit · Against Any death · Only tonight'
	);
	await expect(rulesTab).toHaveText('Rules · 2');

	// Change: the ⋯ opens the rule with its settings; Rules text shows the same rule as text.
	await rules.getByRole('button', { name: 'Protects options' }).tap();
	await page.getByRole('menuitem', { name: 'Change' }).tap();
	dialog = page.getByRole('dialog', { name: 'Edit rule' });
	await expect(dialog.getByRole('combobox', { name: 'Who' })).toHaveText(
		/The player with its reminder/
	);
	await dialog
		.getByRole('checkbox', { name: 'Rules text', includeHidden: true })
		.check({ force: true });
	const text = dialog.getByRole('textbox', { name: 'Rules text' });
	await expect(text).toHaveValue(/"night": true/);
	await text.fill('{ "who": "marked", "token": "Safe", "from": "any" }');
	await expect(dialog.getByTestId('rule-problems')).toContainText('rules.protects.token');
	await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Cancel' }).tap();

	// The rules go with the saved character and survive a reload.
	await page.reload();
	await rulesTab.tap();
	await expect(rules).toContainText('Protects');
	await rules.getByRole('button', { name: 'Curses options' }).tap();
	await page.getByRole('menuitem', { name: 'Remove' }).tap();
	await expect(rules).not.toContainText('Curses');
	await expect(rules).toContainText('Protects');
});

test('a jinx is built with its partner and effects as fields (M79)', async ({ page }) => {
	await page.goto('/character-builder');
	await pickOption(page, page.getByTestId('character-game'), 'Last Orders');
	await page.getByTestId('character-name').fill('Lampkeeper');
	await page.getByTestId('character-ability').fill('Each night*, choose a player: they can’t die.');

	await page.getByRole('tab', { name: /^Rules/ }).tap();
	await page.getByTestId('add-rule').tap();
	const dialog = page.getByRole('dialog', { name: 'Add a rule' });
	await openTab(page, 'Setup');
	await dialog.getByRole('button', { name: /^Pairs with other characters/ }).tap();

	// The partner is picked with the character picker, not typed as an id.
	await dialog.getByRole('button', { name: 'Add to Pairs with other characters' }).tap();
	await page
		.getByRole('dialog', { name: 'Choose a character' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await expect(dialog.getByRole('button', { name: 'Change Piano Player' })).toBeVisible();

	// Effects are added one at a time from the jinx verbs, each with its own fields.
	await dialog.getByRole('combobox', { name: 'Add to Piano Player' }).tap();
	await page.getByRole('option', { name: 'Board shown', exact: true }).tap();
	await expect(dialog.getByRole('combobox', { name: 'Board shown', exact: true })).toHaveText(
		/All of it/
	);
	await expect(dialog.getByTestId('rule-problems')).toHaveText('');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('rules')).toContainText('Piano Player Board shown All of it');
});

test('a rule naming a character picks it, and asks for no words of ours (M84)', async ({
	page
}) => {
	await page.goto('/character-builder');
	await pickOption(page, page.getByTestId('character-game'), 'Last Orders');
	await page.getByTestId('character-name').fill('Lampkeeper');
	await page.getByTestId('character-ability').fill('You might register as the Impostor.');
	await page.getByTestId('reminders').getByRole('button', { name: 'Add a reminder' }).tap();
	await page.getByRole('textbox', { name: 'Reminder 1' }).first().fill('Lit');

	await page.getByRole('tab', { name: /^Rules/ }).tap();

	// A hidden character is picked with the character picker, never typed as an id.
	await page.getByTestId('add-rule').tap();
	let dialog = page.getByRole('dialog', { name: 'Add a rule' });
	await dialog.getByRole('searchbox', { name: 'Find a rule' }).fill('hidden as');
	await dialog.getByRole('button', { name: /^Or hidden as/ }).tap();
	await expect(dialog.getByRole('textbox', { name: 'Or hidden as' })).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Choose a character' }).tap();
	await page
		.getByRole('dialog', { name: 'Choose a character' })
		.getByRole('button', { name: 'Impostor', exact: true })
		.tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('rules')).toContainText('Or hidden as');
	await expect(page.getByTestId('rules')).toContainText('Impostor');

	// Setup preparation asks for the token and its player; the step's words are made from them.
	await page.getByTestId('add-rule').tap();
	dialog = page.getByRole('dialog', { name: 'Add a rule' });
	await dialog.getByRole('searchbox', { name: 'Find a rule' }).fill('setup preparation');
	await dialog.getByRole('button', { name: /^Setup preparation/ }).tap();
	await dialog.getByRole('button', { name: 'Add to Tokens to place' }).tap();
	await expect(dialog.getByRole('combobox', { name: 'Reminder', exact: true })).toBeVisible();
	await expect(dialog.getByRole('combobox', { name: 'On whom' })).toBeVisible();
	for (const words of ['Step text', 'Why', 'Hint'])
		await expect(dialog.getByRole('textbox', { name: words, exact: true })).toHaveCount(0);
});

// Trevor, 2026-12-18: the Character builder chooses the game it is built for (a Game drop-down
// first, as in the Game designer), and its types are that game's.
test("builds a character for another game, with that game's types", async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/character-builder');
	await pickOption(page, page.getByTestId('character-game'), 'Werewolf');
	await page.getByRole('combobox', { name: 'Character type' }).tap();
	await expect(page.getByRole('option')).toHaveText(['Villager', 'Werewolf']);
	await page.getByRole('option', { name: 'Werewolf', exact: true }).tap();
	await page.getByTestId('character-name').fill('Alpha');
	await page.getByTestId('character-ability').fill('Each night, choose a player: they die.');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();

	// It is one of My characters on a Werewolf script, never on a Last Orders one.
	await page.goto('/script-builder');
	const mine = async () => {
		await page.getByRole('combobox', { name: 'Characters from' }).tap();
		await page.getByRole('option', { name: 'My characters', exact: true }).tap();
	};
	await mine();
	await expect(page.getByTestId('character-picker').getByText('Alpha')).toHaveCount(0);
	await pickOption(page, page.getByTestId('builder-game'), 'Werewolf');
	await mine();
	await expect(
		page.getByTestId('character-picker').getByRole('button', { name: 'Alpha', exact: true })
	).toBeVisible();
});

// Trevor, 2026-12-23: "when selecting character type, should show details", set by the game. He
// picked the card under the drop-down, as tall as its tallest type so nothing below moves.
test("shows what the chosen type is, from its game's file", async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/character-builder');
	const about = page.getByTestId('type-about');
	const type = page.getByRole('combobox', { name: 'Character type' });
	const height = async () => (await about.boundingBox())?.height;
	await expect(about).toContainText('How many');

	await pickOption(page, type, 'Henchman');
	const shown = (text: string) => about.getByText(text, { exact: true }).filter({ visible: true });
	await expect(shown('Evil')).toBeVisible();
	await expect(shown('1 to 3, with 5 to 15 players')).toBeVisible();
	const before = await height();
	await pickOption(page, type, 'Stranger');
	await expect(shown('The Storyteller picks')).toBeVisible();
	await expect(shown('Evil')).toHaveCount(0);
	expect(await height()).toBe(before);

	await pickOption(page, page.getByTestId('character-game'), 'Werewolf');
	await pickOption(page, type, 'Werewolf');
	await expect(shown('Werewolves')).toBeVisible();
	await expect(shown('Always 2')).toBeVisible();
});
