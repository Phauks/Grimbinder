import { expect, test, type Locator, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { listedAdmin, signIn } from './admin.ts';
import { signedIn } from './friends.ts';
import { itemAction, libraryItem } from './library-actions.ts';
import { sayNoAi } from './publish-dialog.ts';
import { openManage } from './tabs.ts';

// Who made each part of a Workshop item (Trevor, 2026-12-26: "Credit every part, as drawn").

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC',
	'base64'
);

/**
 * Fills the field after Person. Person's list takes the focus back as it opens, a moment after
 * its words are in, so the next field is pressed first, as a person would.
 */
async function fillAfterPerson(field: Locator, text: string) {
	await field.tap();
	await expect(field).toBeFocused();
	await field.fill(text);
	await expect(field).toHaveValue(text);
}

/** Adds a credit to a row of the Credits window, for each of `works`. */
async function credit(
	page: Page,
	window: Locator,
	part: string,
	who: { name: string; link?: string; works: string[] }
) {
	await window.getByRole('button', { name: `Add a credit for ${part}` }).tap();
	const add = page.getByRole('dialog', { name: `Add a credit for ${part}` });
	await expect(add.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await add.getByRole('combobox', { name: 'Person' }).fill(who.name);
	if (who.link) await fillAfterPerson(add.getByLabel('Link'), who.link);
	for (const work of who.works) await add.getByRole('button', { name: work, exact: true }).tap();
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();
}

test('a creator credits several people on each part, and they show wherever the part does', async ({
	browser
}) => {
	// It takes 17 of the usual 30 seconds on a quiet runner.
	test.slow();
	const { page } = await signedIn(browser, 'crediter');
	const name = `Harbour ${Date.now().toString(36)}`;
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'harbour.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				{ id: '_meta', name },
				{
					id: 'lampkeeper',
					name: 'Lampkeeper',
					team: 'townsfolk',
					ability: 'Each night, learn who is awake.',
					flavor: 'The wick is short and the night is long.'
				},
				{ id: 'tidewatcher', name: 'Tidewatcher', team: 'demon', ability: 'You watch the tide.' }
			])
		)
	});
	const opened = libraryItem(page, name);
	await expect(opened).toBeVisible();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${name}` });
	await publish
		.getByTestId('publish-pictures-file')
		.setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: PNG });
	await expect(publish.getByText('Pictures · 1 of 8')).toBeVisible();
	const row = publish.getByTestId('publish-credits');
	await expect(row).toContainText('None');
	await row.getByRole('button', { name: 'Edit credits' }).tap();

	const window = page.getByRole('dialog', { name: 'Credits', exact: true });
	await credit(page, window, name, { name: 'Ana Ruiz', works: ['Design', 'Rules'] });
	// The https is filled in, and a picture only has art to credit.
	await credit(page, window, 'Picture 1', { name: 'Mei Okafor', link: 'mei.example', works: [] });
	await credit(page, window, 'Picture 1', { name: 'Tomas Lind', works: [] });
	await credit(page, window, 'Lampkeeper', { name: 'Mei Okafor', works: ['Icon'] });
	await credit(page, window, 'Lampkeeper', { name: 'Jo Park', works: ['Flavour text'] });
	await credit(page, window, 'Lampkeeper', { name: 'Sam Vale', works: ['Flavour text'] });
	await credit(page, window, 'Lampkeeper', { name: 'Wrong Person', works: ['Ability'] });
	await window.getByRole('button', { name: 'Remove Wrong Person, Ability' }).tap();
	await expect(window.getByTestId('credits-characters').getByTestId('credit')).toHaveCount(3);
	await window.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row).toContainText('Ana Ruiz, Mei Okafor, Tomas Lind and 2 more');

	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemPage = new URL(page.url()).pathname;

	// The item's page: a row for each kind of work, and a link to the page of whoever gave one.
	const credits = page.getByTestId('item-credits');
	await expect(credits.getByRole('term')).toHaveText(['Design', 'Rules', 'Flavour text', 'Art']);
	await expect(credits.getByRole('definition').nth(2)).toContainText('Jo Park');
	await expect(credits.getByRole('definition').nth(2)).toContainText('Sam Vale');
	await expect(credits.getByRole('link', { name: 'Mei Okafor' })).toHaveAttribute(
		'href',
		'https://mei.example/'
	);
	await credits.getByRole('button', { name: 'Lampkeeper' }).tap();
	const picture = page.getByRole('dialog', { name: 'Lampkeeper' });
	await expect(picture).toContainText('Art by Mei Okafor');
	await picture.getByRole('button', { name: 'Close' }).tap();
	await page.getByRole('button', { name: 'Picture 1, full size' }).tap();
	await expect(page.getByRole('dialog', { name: 'Picture 1' })).toContainText(
		'Art by Mei Okafor and Tomas Lind'
	);

	// Someone else's download carries them to the character's details.
	const { page: other } = await signedIn(browser, 'reader');
	await other.goto(itemPage);
	await other.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(other.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await other.goto('/library');
	await other
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await libraryItem(other, name)
		.getByRole('button', { name: /Lampkeeper/ })
		.first()
		.tap();
	const details = other.getByRole('dialog', { name: 'Lampkeeper' });
	await expect(details.getByTestId('character-credit')).toContainText(
		/Flavour text by Jo Park and Sam Vale.*Icon by Mei Okafor/s
	);
});

test('an admin takes a name off every version, and the author can’t put it back', async ({
	browser
}, testInfo) => {
	const { page } = await signedIn(browser, 'crediter');
	const people = ['Jo Park', 'Sam Vale'].map((name) => ({ name, work: 'flavour' }));
	const item = {
		kind: 'script',
		game: 'wildheart-last-orders',
		name: `Harbour ${Date.now().toString(36)}`,
		about: 'A script by the sea.',
		tags: [],
		access: 'everyone',
		needs: [],
		notes: 'First.',
		ai: [],
		file: [{ id: '_meta', name: 'Harbour' }, 'outlaw', 'cardcounter'],
		credits: [{ place: 'item', people }]
	};
	const checksum = await workshopChecksum(item.file);
	const publish = async (data: object) =>
		(
			await page.request.post('/api/workshop/publish', {
				headers: { Origin: new URL(page.url()).origin },
				data: { ...data, checksum }
			})
		).json();
	const first = await publish(item);
	expect(first).toMatchObject({ ok: true });
	const { id } = first;
	const itemPage = `/workshop/${id}`;
	await page.goto(itemPage);
	await expect(page.getByTestId('item-credits')).toContainText('Jo Park');

	const admin = await (await browser.newContext(testInfo.project.use)).newPage();
	await signIn(admin, listedAdmin(testInfo, 21));
	await admin.goto(itemPage);
	await openManage(admin);
	await admin.getByRole('button', { name: 'Take a name off' }).tap();
	const takeOff = admin.getByRole('alertdialog', { name: 'Take a name off' });
	await takeOff.getByRole('combobox', { name: 'Person' }).tap();
	await admin.getByRole('option', { name: 'Jo Park' }).tap();
	await takeOff.getByRole('button', { name: 'Confirm' }).tap();
	await expect(admin.getByText('Jo Park was taken off')).toBeVisible();

	await page.reload();
	await expect(page.getByTestId('item-credits')).toContainText('Sam Vale');
	await expect(page.getByTestId('item-credits')).not.toContainText('Jo Park');
	expect(await publish({ ...item, id, notes: 'Second.' })).toMatchObject({
		ok: false,
		reason: 'taken-off'
	});
});

// Trevor, 2026-12-26: "Allow credits to by tied to user accounts as well"; "They accept first, as
// drawn".
test('someone credited with their account accepts, then takes their link off', async ({
	browser
}) => {
	const { page: person, username } = await signedIn(browser, 'lawyer');
	const { page } = await signedIn(browser, 'crediter');
	const name = `Harbour ${Date.now().toString(36)}`;
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'harbour.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify([{ id: '_meta', name }, 'outlaw', 'cardcounter']))
	});
	await (await itemAction(libraryItem(page, name), 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${name}` });
	await publish.getByRole('button', { name: 'Edit credits' }).tap();
	const window = page.getByRole('dialog', { name: 'Credits', exact: true });
	await window.getByRole('button', { name: `Add a credit for ${name}` }).tap();
	const add = page.getByRole('dialog', { name: `Add a credit for ${name}` });
	await add.getByRole('combobox', { name: 'Person' }).fill('Mei Okafor');
	await fillAfterPerson(add.getByLabel('Username'), username);
	await expect(add.getByLabel('Link')).toBeDisabled();
	await add.getByRole('button', { name: 'Art', exact: true }).tap();
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(window.getByTestId('credit')).toContainText('Art · Asked');
	await window.getByRole('button', { name: 'Confirm' }).tap();
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemPage = new URL(page.url()).pathname;
	const profile = person.getByTestId('item-credits').getByRole('link', { name: 'Mei Okafor' });

	// Only text until they accept.
	await person.goto(itemPage);
	await expect(person.getByTestId('item-credits')).toContainText('Mei Okafor');
	await expect(profile).toHaveCount(0);
	await person.goto('/workshop/my-items');
	const asked = person.getByTestId('workshop-invitations').getByRole('listitem');
	await expect(asked).toContainText('credits you as Mei Okafor on this script: Art.');
	await asked.getByRole('button', { name: 'Accept' }).tap();
	await expect(asked).toHaveCount(0);

	await person.goto(itemPage);
	await expect(profile).toHaveAttribute('href', `/u/${username}`);
	await person.getByRole('button', { name: 'Remove my link' }).tap();
	await person
		.getByRole('alertdialog', { name: 'Remove my link' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(profile).toHaveCount(0);
	await expect(person.getByTestId('item-credits')).toContainText('Mei Okafor');
	await expect(person.getByRole('button', { name: 'Take my name off' })).toHaveCount(0);
});
