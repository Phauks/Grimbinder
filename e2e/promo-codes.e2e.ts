import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { randomLetters } from './random-name.ts';
import { goTo } from './shell.ts';
import { signInWithCode } from './sign-in.ts';
import { openTab } from './tabs.ts';

// Codes admins hand out (plan M216; Trevor, 2026-12-27): an admin makes one, and someone types it
// on Use a Code or opens its link, which fills it in and is kept through signing in, but never
// uses it until they press the button. What each reward and limit does is in
// worker/promo/promo.test.ts.

const id = () => randomLetters().toUpperCase();
/** The one shape every code has (Trevor, 2026-12-28). */
const CODE = /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

async function adminPage(browser: Browser, testInfo: TestInfo, n: number): Promise<Page> {
	const admin = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await signIn(admin, listedAdmin(testInfo, n));
	return admin;
}

/** Adds something to what the code gives; its dialog is left open. */
async function add(admin: Page, kind: string) {
	await admin.getByRole('button', { name: 'Add something' }).tap();
	await admin.getByRole('menuitem', { name: kind }).tap();
	return admin.getByRole('dialog', { name: kind });
}

test('an admin makes a code to share, and its link gives it to someone who signs up', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const admin = await adminPage(browser, testInfo, 30);
	const name = `Board game expo ${id()}`;
	await goTo(admin, 'Admin', 'Codes');
	await admin.getByRole('main').getByRole('link', { name: 'New Code' }).tap();
	await expect(admin.getByRole('heading', { level: 1, name: 'New Code' })).toBeVisible();

	// A month of Pro is there from the start; a pin is added in the admin's own words.
	await expect(admin.getByTestId('code-gives')).toContainText('1 month, from the day Pro opens');
	const pin = await add(admin, 'Something else');
	await pin.getByLabel('What they get').fill('A free pin');
	await pin.getByRole('button', { name: 'Confirm' }).tap();
	await expect(admin.getByTestId('code-gives')).toContainText('A free pin');
	const mark = await add(admin, 'Mark by their name');
	await mark.getByLabel('Word').fill('Founder');
	await mark.getByRole('button', { name: 'Confirm' }).tap();
	await expect(admin.getByTestId('code-gives')).toContainText('Founder, for good');

	// Nothing is made without a name: it says so, on the tab the name is on.
	await admin.getByRole('button', { name: 'Make 50 codes' }).tap();
	await expect(admin.getByText('Give it a name.')).toBeVisible();
	await admin.getByLabel('Name (only admins see this)').fill(name);
	await admin.getByRole('combobox', { name: 'Kind' }).tap();
	await admin.getByRole('option', { name: 'One code to share' }).tap();
	await openTab(admin, 'Words');
	await admin.getByLabel('Heading').first().fill('Thanks for playing');
	await admin.getByRole('button', { name: 'Make code' }).tap();
	const details = admin.getByRole('dialog', { name });
	const shown = await details.getByText(CODE).innerText();
	expect(shown).toMatch(CODE);
	const code = shown.replaceAll('-', '');
	await expect(details).toContainText('Nobody yet');

	// The link fills the code in and shows the gift, and signing up comes back to it.
	await page.goto(`/use-a-code#${code}`);
	await expect(page.getByRole('textbox', { name: 'Your code' })).toHaveValue(code);
	const gift = page.getByTestId('gift');
	await expect(gift).toContainText('Thanks for playing');
	await expect(gift).toContainText('1 month of Pro');
	await page.getByRole('button', { name: 'Sign in to use it' }).tap();
	const email = `${testInfo.project.name}-code-${id().toLowerCase()}@example.com`;
	await signInWithCode(page, email, page.getByTestId('sign-in'));
	await expect(page).toHaveURL(new RegExp(`/use-a-code#${code}$`));
	const use = page.getByRole('button', { name: 'Get my gift' });
	await expect(use).toBeEnabled();
	await expect(gift).toContainText('Thanks for playing');

	await use.tap();
	await expect(gift).toContainText('Enjoy!');
	await expect(gift).toContainText('Starts the day Pro opens');
	await expect(gift).toContainText('Show this screen to collect it');

	// It is still theirs to show later, and they can't use it twice.
	await page.reload();
	await expect(gift).toContainText('Enjoy!');
	await expect(use).toBeHidden();

	// The mark shows by their name once they say so, and they can take it off in their Profile.
	await gift.getByRole('button', { name: 'Show it by my name' }).tap();
	await expect(gift.getByRole('button', { name: 'Shown by your name' })).toBeDisabled();
	await page.goto('/profile');
	const band = page.getByTestId('profile-preview').getByTestId('plan-mark-band');
	await expect(band).toHaveText('FOUNDER');
	await page.getByRole('combobox', { name: 'Mark by my name' }).tap();
	await page.getByRole('option', { name: 'None' }).tap();
	await expect(band).toHaveCount(0);

	// The admin sees who used it, ticks the pin off, and switches the code off.
	await admin.reload();
	await expect(details).toContainText('A free pin');
	await details.getByRole('checkbox', { name: 'Given: A free pin' }).tap();
	await expect(details.getByRole('checkbox', { name: 'Given: A free pin' })).toBeChecked();
	await details.getByText('Working', { exact: true }).tap();
	await expect(details.getByRole('checkbox', { name: 'Working' })).not.toBeChecked();
	await admin.context().close();
});

test('someone types a code from a card, which works once', async ({ page, browser }, testInfo) => {
	test.slow();
	const admin = await adminPage(browser, testInfo, 17);
	await admin.goto('/codes/new-code');
	await openTab(admin, 'Code');
	const name = `Cards ${id()}`;
	await admin.getByLabel('Name (only admins see this)').fill(name);
	await admin.getByLabel('How many codes').fill('12');
	await openTab(admin, 'Card');
	await admin.getByLabel('Heading').first().fill('Thanks for stopping by');
	await admin.getByRole('button', { name: 'Make 12 codes' }).tap();
	const details = admin.getByRole('dialog', { name });
	const download = admin.waitForEvent('download');
	await details.getByRole('button', { name: 'Download list' }).tap();
	const file = await (await download).createReadStream();
	const lines = (await file.setEncoding('utf8').toArray()).join('').trim().split('\r\n');
	expect(lines).toHaveLength(13);
	const [code, link] = lines[1].split(',');
	expect(code).toMatch(CODE);
	expect(new URL(link).hash).toBe(`#${code.replaceAll('-', '')}`);

	// Ten cards on the first page and two on the next, each with its own code.
	await details.getByRole('button', { name: 'Print cards' }).tap();
	const print = admin.getByRole('dialog', { name: 'Print cards' });
	await expect(print).toContainText('2 pages');
	await expect(print.getByTestId('gift-card')).toHaveCount(10);
	await expect(print.getByTestId('gift-card').first()).toContainText('Thanks for stopping by');
	await expect(print.getByTestId('gift-card').first()).toContainText('Free promotion.');
	// The dialog stays closed: what would be on paper is read as the browser is asked to print.
	await admin.evaluate(() => {
		window.print = () => {
			const cards = [...document.querySelectorAll('.print-root [data-testid="gift-card"]')];
			document.body.dataset.printed = cards.map((card) => card.textContent).join();
			window.dispatchEvent(new Event('afterprint'));
		};
	});
	await print.getByRole('button', { name: 'Print', exact: true }).tap();
	await expect(print).toBeHidden();
	const printed = (await admin.locator('body').getAttribute('data-printed')) ?? '';
	expect(lines.slice(1).filter((line) => printed.includes(line.split(',')[0]))).toHaveLength(12);
	await admin.context().close();

	await signIn(page, `${testInfo.project.name}-card-${id().toLowerCase()}@example.com`);
	await goTo(page, 'You', 'Use a Code');
	const field = page.getByRole('textbox', { name: 'Your code' });
	// The last character looks it up, with nothing to press.
	await field.pressSequentially('WRNG-WRNG-WRN');
	await expect(page.getByText('Type all 12 letters and numbers.')).toBeVisible();
	await field.press('G');
	await expect(page.getByText('We don’t know this code. Check it and try again.')).toBeVisible();
	// Typed as people do, in small letters.
	await page.getByRole('button', { name: 'Clear' }).tap();
	await expect(field).toHaveValue('');
	await field.pressSequentially(code.toLowerCase());
	await page.getByRole('button', { name: 'Get my gift' }).tap();
	await expect(page.getByTestId('gift')).toContainText('Enjoy!');
	await page.getByRole('button', { name: 'Use another code' }).tap();
	await expect(field).toHaveValue('');
	await expect(page.getByRole('heading', { name: 'Where codes come from' })).toBeVisible();

	const other = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await other.goto(link.replace(/^https?:\/\/[^/]+/, ''));
	await expect(other.getByText('This code is used up.')).toBeVisible();
	await other.context().close();
});

test('account settings lead to Use a Code', async ({ page }, testInfo) => {
	await signIn(page, `${testInfo.project.name}-row-${id().toLowerCase()}@example.com`);
	await page.getByTestId('account-settings').getByRole('link', { name: 'Open' }).tap();
	await expect(page.getByRole('heading', { level: 1, name: 'Use a Code' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Where codes come from' })).toBeVisible();
});
