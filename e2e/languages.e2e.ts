import { expect, test, type Page } from '@playwright/test';
import { signedIn } from './friends.ts';
import { itemAction, libraryItem } from './library-actions.ts';
import { pickOption } from './new-game.ts';
import { sayNoAi } from './publish-dialog.ts';
import { expectWayBack } from './shell.ts';

// A Workshop item in several languages (Trevor, 2026-12-23): its words are translated side by side
// on one Languages page, published with it, and each reader gets the item in their own language.

const NAME = 'Lantern Keeper';
const ABOUT = 'Each night, learn how many lanterns are lit.';

/** A character of the reader's own, as the Character builder saves it. */
async function keepCharacter(page: Page, ability = ABOUT) {
	await page.evaluate(
		([name, ability]) => {
			const entry = { id: 'lanternkeeper', name, team: 'townsfolk', ability, reminders: ['Lit'] };
			localStorage.setItem(
				'grim-games:characters',
				JSON.stringify({
					version: 1,
					characters: [{ savedId: 'lantern', entry, updatedAt: 1 }]
				})
			);
		},
		[NAME, ability]
	);
}

const line = (page: Page, text: string) =>
	page.getByTestId('languages-line').filter({ hasText: text });

async function openLanguages(page: Page) {
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${NAME}`) })
		.first()
		.tap();
	await (await itemAction(libraryItem(page, NAME), 'Languages')).tap();
	await expect(page.getByRole('heading', { name: 'Languages', level: 1 })).toBeVisible();
}

test('translates an item, publishes it, and readers get it in their language', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'translator');
	await keepCharacter(page);
	await openLanguages(page);
	await expectWayBack(page);

	const progress = page.getByTestId('languages-progress');
	await expect(progress).toHaveText('0 of 3 checked');
	await expect(line(page, ABOUT).getByRole('textbox')).toBeDisabled();
	await pickOption(page, page.getByTestId('languages-language'), 'Español');
	const ability = line(page, ABOUT);
	await ability.getByRole('textbox', { name: 'Ability in Español' }).fill('Cada noche, cuenta.');
	await expect(ability.getByRole('checkbox', { name: 'Checked' })).toBeChecked();
	await expect(progress).toHaveText('1 of 3 checked');
	await page.getByRole('textbox', { name: 'Name in Español' }).fill('Guardián de los faroles');

	// Kept as it was typed, and Not checked yet lists what is left.
	await page.reload();
	await expect(progress).toHaveText('2 of 3 checked');
	await expect(ability.getByRole('textbox')).toHaveValue('Cada noche, cuenta.');
	await pickOption(page, page.getByTestId('languages-show'), 'Not checked yet');
	await expect(page.getByTestId('languages-line')).toHaveCount(1);

	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${NAME}`) })
		.first()
		.tap();
	await (await itemAction(libraryItem(page, NAME), 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${NAME}` });
	await expect(publish.getByTestId('publish-languages')).toContainText(
		'English and Español (2 of 3 checked)'
	);
	await sayNoAi(publish);
	await publish.getByLabel("What's new").fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	await expect(page.getByRole('heading', { name: NAME, level: 1 })).toBeVisible();
	await expect(page.getByTestId('workshop-languages')).toHaveText('English and Español');

	const reader = await browser.newContext({ locale: 'es-MX', hasTouch: true });
	const theirs = await reader.newPage();
	await theirs.goto(page.url());
	await expect(
		theirs.getByRole('heading', { name: 'Guardián de los faroles', level: 1 })
	).toBeVisible();
	await pickOption(theirs, theirs.getByTestId('workshop-language'), 'English');
	await expect(theirs.getByRole('heading', { name: NAME, level: 1 })).toBeVisible();
	await reader.close();
});

test('an original that changed asks for its translation again', async ({ page }) => {
	await page.goto('/library');
	await keepCharacter(page);
	await openLanguages(page);
	await pickOption(page, page.getByTestId('languages-language'), 'Deutsch');
	await line(page, ABOUT).getByRole('textbox').fill('Jede Nacht.');
	await expect(page.getByTestId('languages-progress')).toHaveText('1 of 3 checked');
	// Written a moment after the last key; leaving the page writes it too.
	await page.goto('/library');
	await keepCharacter(page, 'Each day, light one lantern.');
	await openLanguages(page);
	const changed = line(page, 'Each day, light one lantern.');
	await expect(changed).toContainText('The original has changed since you translated it');
	await expect(changed.getByRole('textbox')).toHaveValue('Jede Nacht.');
	const tick = changed.getByRole('checkbox', { name: 'Checked' });
	await expect(tick).not.toBeChecked();
	await tick.tap();
	await expect(page.getByTestId('languages-progress')).toHaveText('1 of 3 checked');
});
