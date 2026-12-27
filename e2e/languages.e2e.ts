import { expect, test, type Page } from '@playwright/test';
import type { TranslateAsk } from '../src/lib/core/helper/translate.ts';
import { listedAdmin, signIn } from './admin.ts';
import { signedIn } from './friends.ts';
import { itemAction, libraryItem } from './library-actions.ts';
import { join } from './demo-room.ts';
import { pickOption, toBoard } from './new-game.ts';
import { openTab } from './tabs.ts';
import { sayNoAi } from './publish-dialog.ts';
import { expectWayBack } from './shell.ts';

// A Workshop item in several languages (Trevor, 2026-12-23): its words are translated side by side
// on one Languages page, published with it, and each reader gets the item in their own language.

const NAME = 'Lantern Keeper';
const ABOUT = 'Each night, learn how many lanterns are lit.';

/** A character of the reader's own, as the Character builder saves it. */
async function keepCharacter(page: Page, ability = ABOUT, name = NAME) {
	await page.evaluate(
		([name, ability, savedId]) => {
			const entry = { id: 'lanternkeeper', name, team: 'townsfolk', ability, reminders: ['Lit'] };
			localStorage.setItem(
				'grim-games:characters',
				JSON.stringify({
					version: 1,
					characters: [{ savedId, entry, updatedAt: 1 }]
				})
			);
		},
		[name, ability, name === NAME ? 'lantern' : name.replaceAll(' ', '-')]
	);
}

const line = (page: Page, text: string) =>
	page.getByTestId('languages-line').filter({ has: page.getByText(text, { exact: true }) });

async function openLanguages(page: Page, name = NAME) {
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(libraryItem(page, name), 'Languages')).tap();
	await expect(page.getByRole('heading', { name: 'Languages', level: 1 })).toBeVisible();
}

test('translates an item, publishes it, and readers get it in their language', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'translator');
	await keepCharacter(page);
	await openLanguages(page);
	// The Helper is for admins alone until Pro is sold.
	await expect(page.getByTestId('languages-translate')).toHaveCount(0);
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
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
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
	await expect(changed).toContainText('The original has changed since your translation');
	await expect(changed.getByRole('textbox')).toHaveValue('Jede Nacht.');
	const tick = changed.getByRole('checkbox', { name: 'Checked' });
	await expect(tick).not.toBeChecked();
	await tick.tap();
	await expect(page.getByTestId('languages-progress')).toHaveText('1 of 3 checked');
});

test('a table reads one script in two languages', async ({ page, browser }) => {
	test.slow(); // Three devices.
	const lantern = {
		id: 'lanternkeeper',
		name: NAME,
		team: 'townsfolk',
		ability: ABOUT,
		reminders: ['Lit']
	};
	const others = ['Baker', 'Smith', 'Miller', 'Cooper'].map((name) => ({
		id: name.toLowerCase(),
		name,
		team: 'townsfolk',
		ability: 'Nothing special.'
	}));
	const file = JSON.stringify([
		{ id: '_meta', name: 'Lanterns at Dusk' },
		lantern,
		...others,
		'apothecary',
		'outlaw'
	]);
	await page.goto('/library');
	await page
		.locator('input[type=file]')
		.first()
		.setInputFiles({ name: 'dusk.json', mimeType: 'application/json', buffer: Buffer.from(file) });
	const item = libraryItem(page, 'Lanterns at Dusk');
	await (await itemAction(item, 'Languages')).tap();
	await pickOption(page, page.getByTestId('languages-language'), 'Español');
	const write = (original: string, words: string) =>
		line(page, original).first().getByRole('textbox').fill(words);
	await write('Lanterns at Dusk', 'Faroles al anochecer');
	await write(NAME, 'Guardián');
	await write(ABOUT, 'Cada noche, cuenta los faroles.');
	await write('Lit', 'Encendido');
	await expect(page.getByTestId('languages-progress')).toContainText('4 of');

	// Played from the Library: this device reads English, so nothing on it changes.
	await page.goto('/library');
	await page
		.getByRole('button', { name: /^Lanterns at Dusk/ })
		.first()
		.tap();
	await item.getByRole('button', { name: 'Play', exact: true }).tap();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');

	const spanish = { ...test.info().project.use, locale: 'es-MX' };
	const theirs = await join(browser, spanish, code, 'Ana', { trust: true });
	await expect(theirs.getByText('Encendido').first()).toBeVisible();
	await openTab(theirs, 'Script');
	await expect(theirs.locator('[data-character="lanternkeeper"]').first()).toContainText(
		'Guardián'
	);
	await expect(theirs.getByText('Cada noche, cuenta los faroles.').first()).toBeVisible();
	await expect(theirs.getByRole('heading', { name: 'Faroles al anochecer' })).toBeAttached();

	const english = await join(browser, test.info().project.use, code, 'Bo', { trust: true });
	await expect(english.getByText('Lit', { exact: true }).first()).toBeVisible();
	await openTab(english, 'Script');
	await expect(english.locator('[data-character="lanternkeeper"]').first()).toContainText(ABOUT);
	await theirs.context().close();
	await english.context().close();
});

test('an admin has the Helper translate what is missing', async ({ page }, testInfo) => {
	// What a real model answers is not tested here; worker/helper.test.ts tests the server.
	await signIn(page, listedAdmin(testInfo, 13));
	// The account keeps what an earlier try translated, so each try has a character of its own.
	const name = `${NAME} ${Date.now()}`;
	await keepCharacter(page, ABOUT, name);
	await page.route('**/api/helper', (route) =>
		route.fulfill({ json: { allowed: true, left: 74 } })
	);
	const asked: TranslateAsk[] = [];
	await page.route('**/api/helper/translate', (route) => {
		const ask = route.request().postDataJSON() as TranslateAsk;
		asked.push(ask);
		const words = Object.fromEntries(
			Object.entries(ask.texts).map(([place, text]) => [place, `${text} (es)`])
		);
		return route.fulfill({ json: { allowed: true, left: 73, words } });
	});
	await openLanguages(page, name);
	const button = page.getByTestId('languages-translate');
	await expect(button).toBeDisabled();
	await pickOption(page, page.getByTestId('languages-language'), 'Español');
	await line(page, name).first().getByRole('textbox').fill('Guardián');
	const note = page.getByTestId('languages-helper');
	await expect(note).toContainText('uses 1 of your 74');
	await button.tap();

	// Only what was empty, and nothing it wrote counts as checked.
	const ability = line(page, ABOUT).first();
	await expect(ability.getByRole('textbox')).toHaveValue(`${ABOUT} (es)`);
	await expect(ability).toContainText('Translated by the Helper');
	await expect(line(page, name).first().getByRole('textbox')).toHaveValue('Guardián');
	expect(asked).toHaveLength(1);
	expect(asked[0]).toMatchObject({ from: 'en', to: 'es', names: { [name]: 'Guardián' } });
	expect(Object.values(asked[0].texts)).not.toContain(name);
	await expect(page.getByTestId('languages-progress')).toContainText('1 of');
	await expect(button).toBeDisabled();
	await ability.getByRole('checkbox', { name: 'Checked' }).tap();
	await expect(page.getByTestId('languages-progress')).toContainText('2 of');

	// Kept on the device, and Publish can't then say that no AI was used.
	await page.reload();
	await expect(ability).toContainText('Translated by the Helper');
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(libraryItem(page, name), 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${name}` });
	await expect(publish.getByRole('combobox', { name: 'AI use' })).toContainText('AI helped');
	await expect(publish).toContainText('The Helper translated some of its words');
});
