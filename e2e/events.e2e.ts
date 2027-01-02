import { expect, test, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { signedIn } from './friends.ts';
import { pageAction } from './page-actions.ts';
import { goTo } from './shell.ts';

// Events (plan M229; Trevor, 2026-12-31, picked "B": the list with the chosen event beside it,
// "allow adding logo, links, pictures, etc"): anyone suggests one, an admin lets it in, and anyone
// reads it, signed in or not.

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC',
	'base64'
);
const YEAR = new Date().getFullYear() + 1;

/** The local server is kept between runs, so each run's names are its own. */
const named = (name: string) => `${name} ${Date.now().toString(36)}`;
const event = (page: Page) => page.getByTestId('event');
const row = (page: Page, name: string) =>
	page.getByTestId('events-list').getByRole('link', { name: new RegExp(name) });

const expectLogo = (page: Page) =>
	expect
		.poll(() =>
			event(page)
				.locator('header img')
				.evaluate((img: HTMLImageElement) => img.naturalWidth)
		)
		.toBe(3);

async function fill(page: Page, name: string) {
	const form = page.getByRole('dialog');
	const send = form.getByRole('button', { name: 'Send' });
	await form.getByLabel('Name', { exact: true }).fill(name);
	await form.getByLabel('Website').fill('example.com/dice');
	await form.getByLabel('First day').fill(`${YEAR}-07-09`);
	await expect(form.getByLabel('Last day')).toHaveValue(`${YEAR}-07-09`);
	await form.getByLabel('Last day').fill(`${YEAR}-07-11`);
	await form.getByRole('combobox', { name: 'Country' }).fill('Ireland');
	await page.getByRole('option', { name: 'Ireland', exact: true }).tap();
	await form.getByLabel('Venue').fill('Town Hall');
	await expect(send).toBeDisabled();
	await form.getByLabel('City').fill('Galway');
	await form.getByLabel('Ticket price').fill('From €20');
	await form.getByLabel('About').fill('Three days of games.');
	await form.getByTestId('publish-logo-file').setInputFiles({
		name: 'logo.png',
		mimeType: 'image/png',
		buffer: PNG
	});
	await expect(form.getByTestId('publish-picture')).toHaveCount(1);
	// Left in the field, not added by hand.
	await form.getByLabel('Paste a link').fill('https://discord.gg/example');
	await expect(send).toBeDisabled();
	await form.getByRole('button', { name: 'Board games' }).tap();
	await expect(send).toBeEnabled();
	await send.tap();
	await expect(form).toBeHidden();
}

test('someone suggests an event, an admin adds it, and anyone reads it', async ({
	page,
	browser
}, testInfo) => {
	// Three people on three devices, one after the other.
	test.slow();
	const name = named('Dice Weekend');
	const { page: player, username } = await signedIn(browser, 'suggester');
	await goTo(player, 'Social', 'Events');
	await (await pageAction(player, 'Suggest an event')).tap();
	await fill(player, name);
	await expect(event(player)).toContainText('We’ll check it before it shows.');
	await expect(event(player).getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);

	const reader = await (await browser.newContext(testInfo.project.use)).newPage();
	// The picture check doesn't run here, and until it has, only the event's own people see one.
	await reader.route('**/api/events/*/picture/*', (route) =>
		route.fulfill({ body: PNG, contentType: 'image/png' })
	);
	const path = new URL(player.url()).pathname;
	await reader.goto(path);
	await expect(reader.getByText('This event is over, or it was taken down.')).toBeVisible();

	await signIn(page, listedAdmin(testInfo, 35));
	await page.goto('/events');
	await page
		.getByTestId('events-check')
		.getByRole('link', { name: new RegExp(name) })
		.tap();
	await expect(event(page)).toContainText(`Suggested by ${username}`);
	await expectLogo(page);
	await event(page).getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(event(page)).toContainText('Checked');

	await reader.reload();
	const facts = event(reader);
	await expect(facts).toContainText(`July 9 to 11, ${YEAR}`);
	await expect(facts).toContainText('Town Hall');
	await expect(facts).toContainText('Galway, Ireland');
	await expect(facts.getByRole('link', { name: /Town Hall/ })).toHaveAttribute(
		'href',
		/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Town\+Hall%2C\+Galway%2C\+Ireland$/
	);
	await expect(facts).toContainText('Board games');
	await expect(facts).toContainText('From €20');
	await expect(facts.getByRole('link', { name: 'Visit example.com' })).toHaveAttribute(
		'href',
		'https://example.com/dice'
	);
	await expect(facts.getByRole('link', { name: 'Discord' })).toBeVisible();
	await expectLogo(reader);

	// Its own calendar, and the list it is in.
	await reader.getByRole('button', { name: 'Add to calendar' }).tap();
	const file = reader.waitForEvent('download');
	await reader.getByRole('menuitem', { name: 'Calendar file' }).tap();
	expect((await file).suggestedFilename()).toMatch(/\.ics$/);
	await reader.goto('/events');
	await reader.getByLabel('Search events').fill(name);
	await expect(row(reader, name)).toHaveCount(1);
	const type = reader.getByTestId('events-type');
	await type.tap();
	await reader.getByRole('option', { name: 'Wargames' }).tap();
	await expect(row(reader, name)).toHaveCount(0);
	await type.tap();
	await reader.getByRole('option', { name: 'Board games' }).tap();
	await expect(row(reader, name)).toHaveCount(1);
	await reader.getByLabel('Search events').fill('nothing is called this');
	await expect(reader.getByText('No events')).toBeVisible();

	// The one who suggested it hears.
	await player.goto('/events');
	const notice = player.getByRole('dialog', { name: 'Your event is on the Events page' });
	await expect(notice).toContainText(name);
	await notice.getByRole('button', { name: 'See it' }).tap();
	await expect(player).toHaveURL(new RegExp(`${path}$`));
	await player.context().close();
	await reader.context().close();
});

test('an admin’s edit goes back to whoever suggested the event, who approves it', async ({
	page,
	browser
}, testInfo) => {
	// Two people, one after the other.
	test.slow();
	const name = named('Edited Weekend');
	const { page: player, username } = await signedIn(browser, 'approver');
	await player.goto('/events');
	await (await pageAction(player, 'Suggest an event')).tap();
	await fill(player, name);

	await signIn(page, listedAdmin(testInfo, 37));
	await page.goto(new URL(player.url()).pathname);
	await event(page).getByRole('button', { name: 'Edit', exact: true }).tap();
	const form = page.getByRole('dialog');
	await expect(form).toContainText(`${username} approves your changes before it’s posted.`);
	await form.getByLabel('Ticket price').fill('From €25');
	await form.getByRole('button', { name: 'Save' }).tap();
	await expect(event(page)).toContainText(`${username} hasn’t approved the edit yet.`);
	await expect(event(page).getByRole('button', { name: 'Add', exact: true })).toBeDisabled();

	await player.goto('/events');
	const notice = player.getByRole('dialog', { name: 'We edited your event' });
	await notice.getByRole('button', { name: 'See it' }).tap();
	await expect(event(player)).toContainText('We edited: Tickets');
	await expect(event(player)).toContainText('From €25');
	await event(player).getByRole('button', { name: 'Approve', exact: true }).tap();
	await expect(event(player)).toContainText('Checked');
	await expect(player.getByTestId('events-approve')).toHaveCount(0);
	await player.context().close();
});

test('the list stays beside the event where both fit, and gives way where not', async ({
	page
}, testInfo) => {
	await signIn(page, listedAdmin(testInfo, 36));
	await page.goto('/events');
	const name = named('Listed');
	const answer = await page.request.post('/api/events', {
		headers: { Origin: new URL(page.url()).origin },
		data: {
			name,
			from: `${YEAR}-03-05`,
			to: `${YEAR}-03-05`,
			site: 'https://example.com',
			links: [],
			pictures: []
		}
	});
	expect(answer.ok()).toBe(true);
	await page.reload();
	await expect(row(page, name)).toBeVisible();
	expect((await row(page, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await row(page, name).tap();
	await expect(event(page)).toContainText('Online');
	await expect(page).toHaveTitle(name);
	const both = (await page.getByTestId('events').boundingBox())!.width >= 704;
	await expect(row(page, name)).toHaveCount(both ? 1 : 0);
	if (!both) {
		await page.getByRole('link', { name: 'Events' }).first().tap();
		await expect(row(page, name)).toBeVisible();
		await row(page, name).tap();
	}
	const more = both ? event(page) : page;
	await more
		.getByRole('button', { name: /^More( actions)?$/ })
		.first()
		.tap();
	await page.getByRole('menuitem', { name: 'Delete' }).tap();
	await page
		.getByRole('alertdialog', { name: `Delete ${name}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page).toHaveURL(/\/events$/);
	await expect(row(page, name)).toHaveCount(0);
});
