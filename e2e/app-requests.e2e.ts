import { expect, test, type Locator, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { forumEmail, mayWrite, member, sayAdult } from './forum-people.ts';
import { itemAction } from './library-actions.ts';
import { pickScript, toBoard } from './new-game.ts';
import { expectNothingCovered } from './occlusion.ts';
import { goTo, openFeedback } from './shell.ts';

// The forum's App requests board and the Feedback window (Trevor, 2026-12-25: "Yes, one board for
// every request", "Yes, all six"). Who may read what is in worker/forum/requests.test.ts.

const feedback = (page: Page) => page.getByRole('dialog', { name: 'Feedback' });
const posts = (page: Page) => page.getByTestId('forum-posts').getByRole('listitem');
const closeSent = (page: Page) =>
	page
		.getByRole('dialog', { name: 'See what’s sent' })
		.getByRole('button', { name: 'Close' })
		.tap();
/** The form scrolls under its buttons on a phone; its end is where nothing may be left under them. */
const toFormEnd = (form: Locator) =>
	form.getByRole('button', { name: 'Report it instead' }).scrollIntoViewIfNeeded();
/** Opens what was just sent; leaving a board asks first. */
async function openFromBoard(page: Page) {
	await feedback(page).getByRole('button', { name: 'Open' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Leave the game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
}

test('feedback posted in the forum opens as a request, and an admin says how far it is', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const title = `The bell rings ${Date.now()}`;
	await signIn(page, forumEmail());
	await mayWrite(page);
	await page.goto('/');
	await openFeedback(page);
	const form = feedback(page);

	// Typing starts at once, and what was typed is still there after closing the window.
	await expect(form.getByRole('textbox', { name: 'Title' })).toBeFocused();
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Post' }).fill('I paused the timer.');
	await page.keyboard.press('Escape');
	await expect(form).toBeHidden();
	await page.reload();
	await openFeedback(page);
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue(title);
	await expect(form.getByRole('textbox', { name: 'Post' })).toHaveValue('I paused the timer.');

	// It says who can read it, and problem details are for a fix.
	const readers = form.getByTestId('request-readers');
	await expect(readers).toContainText('Everyone in the forum can read this');
	const details = form.getByLabel('Include problem details');
	await expect(details).toBeChecked();
	await form.getByRole('combobox', { name: 'Ask for' }).tap();
	await expect(page.getByRole('option')).toHaveText(['A fix', 'A new feature', 'An answer']);
	await page.getByRole('option', { name: 'A new feature' }).tap();
	await expect(details).toBeDisabled();
	await expect(details).not.toBeChecked();
	await form.getByRole('combobox', { name: 'Ask for' }).tap();
	await page.getByRole('option', { name: 'A fix' }).tap();
	await expect(details).toBeChecked();
	await expect(form.getByRole('textbox', { name: 'Contact' })).toHaveCount(0);
	await toFormEnd(form);
	await expectNothingCovered(page);
	await form.getByRole('button', { name: 'Post', exact: true }).tap();

	await expect(form.getByTestId('feedback-sent')).toContainText('Posted in App requests.');
	await form.getByRole('button', { name: 'Open' }).tap();
	await expect(page).toHaveURL(/\/forum\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(page.getByTestId('request-status')).toContainText('New');
	await expect(page.getByTestId('request-status')).toContainText('Everyone in the forum');
	const sent = page.getByTestId('request-sent');
	await expect(sent).toContainText('Only you and the admins see this');
	await sent.getByRole('button', { name: 'Details' }).tap();
	await page
		.getByRole('dialog', { name: 'Details' })
		.getByRole('button', { name: 'Close' })
		.first()
		.tap();
	await expectNothingCovered(page);
	// Sent, so the window starts empty again.
	await openFeedback(page);
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('');
	await form.getByRole('button', { name: 'Cancel' }).tap();
	expect(await page.evaluate(() => localStorage.getItem('grim-games:feedback-words'))).toBeNull();

	// Someone else reads the post, and nothing it was sent with.
	const other = await member(browser);
	await other.page.goto(page.url());
	await expect(other.page.getByText('I paused the timer.')).toBeVisible();
	await expect(other.page.getByTestId('request-sent')).toHaveCount(0);

	// An admin finds it on its board, and says how far it is.
	const desk = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await signIn(desk, listedAdmin(testInfo, 13));
	await mayWrite(desk);
	await desk.reload();
	await goTo(desk, 'Social', 'Forum');
	await desk.getByRole('combobox', { name: 'Board' }).tap();
	await desk.getByRole('option', { name: 'App requests' }).tap();
	await desk.getByRole('searchbox', { name: 'Search posts' }).fill(title);
	await expect(posts(desk)).toHaveCount(1);
	await posts(desk).getByRole('link', { name: title }).tap();
	await expect(desk.getByTestId('request-sent')).toContainText('Only admins see this');
	await desk.getByRole('combobox', { name: 'Status' }).tap();
	await expect(desk.getByRole('option')).toHaveText([
		'New',
		'To do',
		'In progress',
		'Done',
		'Not planned'
	]);
	await desk.getByRole('option', { name: 'In progress' }).tap();
	await expect(desk.getByRole('combobox', { name: 'Status' })).toHaveText(/In progress/);
	await expectNothingCovered(desk);
	await desk.getByRole('link', { name: 'Forum' }).last().tap();
	await desk.getByRole('combobox', { name: 'Status' }).tap();
	await desk.getByRole('option', { name: 'In progress' }).tap();
	await expect(posts(desk)).toContainText([title]);
	await expect(posts(desk).first()).toContainText('In progress');
	await expect(posts(desk).first()).toContainText('Fix');
	await expectNothingCovered(desk);

	await page.reload();
	await expect(page.getByTestId('request-status')).toContainText('In progress');
});

test('feedback can stay between its writer and the admins, at any age', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const title = `Charged twice ${Date.now()}`;
	await signIn(page, forumEmail());
	await page.goto('/');
	await openFeedback(page);
	const form = feedback(page);
	// Without a yes to 18 it starts private; the forum takes one.
	const keep = form.getByLabel('Keep it between me and the admins');
	await expect(keep).toBeChecked();
	await form.getByText('Keep it between me and the admins').tap();
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await adult.getByRole('button', { name: 'Cancel' }).tap();
	await expect(keep).toBeChecked();
	await expect(form.getByTestId('request-readers')).toContainText('Only you and the admins');
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Post' }).fill('For the same month.');
	await form.getByRole('button', { name: 'Send' }).tap();
	await form.getByRole('button', { name: 'Open' }).tap();
	await expect(page).toHaveURL(/\/forum\/request\/\d+$/);
	await expect(page.getByTestId('request-status')).toContainText('and the admins can read this');

	// An admin answers in the app; nobody else can open it.
	const other = await member(browser);
	await other.page.goto(page.url());
	await expect(other.page.getByText('This post is no longer here.')).toBeVisible();
	const desk = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await signIn(desk, listedAdmin(testInfo, 14));
	await desk.goto(page.url());
	await desk.getByRole('textbox', { name: 'Your reply' }).fill('We gave it back.');
	await desk.getByRole('button', { name: 'Reply', exact: true }).tap();
	await expect(desk.getByTestId('forum-replies')).toContainText('We gave it back.');
	await expectNothingCovered(desk);

	// The writer finds it under Forum, which is otherwise closed to them.
	await page.goto('/forum');
	await expect(page.getByText('The forum is for people 18 or over')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Your requests' })).toBeVisible();
	await expect(posts(page)).toContainText('1 reply');
	await expectNothingCovered(page);
	await posts(page).getByRole('link', { name: title }).tap();
	await expect(page.getByTestId('forum-replies')).toContainText('We gave it back.');

	await page
		.getByRole('button', { name: /^More for / })
		.first()
		.tap();
	await page.getByRole('menuitem', { name: 'Delete' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this request?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page).toHaveURL(/\/forum$/);
	await expect(posts(page)).toHaveCount(0);
});

test('feedback sent signed out goes to the admins, and something harmful to Report', async ({
	page
}, testInfo) => {
	const title = `No account ${Date.now()}`;
	await page.goto('/');
	await openFeedback(page);
	const form = feedback(page);
	await expect(form.getByLabel('Keep it between me and the admins')).toBeDisabled();
	await expect(form.getByTestId('request-readers')).toContainText('Only the admins can read this');
	await form.getByRole('button', { name: 'Report it instead' }).tap();
	const report = page.getByRole('dialog', { name: 'Report' });
	await expect(report.getByRole('combobox', { name: 'Kind' })).toHaveText(
		/Harmful or private content/
	);
	await report.getByRole('button', { name: 'Cancel' }).tap();

	await openFeedback(page);
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Post' }).fill('It said try again.');
	await form.getByRole('textbox', { name: 'Contact' }).fill('me on Discord');
	await toFormEnd(form);
	await expectNothingCovered(page);
	await form.getByRole('button', { name: 'Send' }).tap();
	await expect(form.getByTestId('feedback-sent')).toContainText('Sent to the admins.');
	await expect(form.getByRole('button', { name: 'Open' })).toHaveCount(0);
	await form.getByRole('button', { name: 'Close' }).last().tap();

	await signIn(page, listedAdmin(testInfo, 15));
	await mayWrite(page);
	await page.goto('/forum');
	await page.getByRole('searchbox', { name: 'Search posts' }).fill(title);
	// Only App requests lists what isn't in the forum.
	await expect(page.getByText('No matches')).toBeVisible();
	await page.getByRole('combobox', { name: 'Board' }).tap();
	await page.getByRole('option', { name: 'App requests' }).tap();
	await expect(posts(page)).toContainText('Signed out');
	await posts(page).getByRole('link', { name: title }).tap();
	await expect(page.getByTestId('request-sent')).toContainText('me on Discord');
	await expect(page.getByText('nobody would see a reply here')).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveCount(0);
});

test('a new post on App requests can be kept from the forum', async ({ page }) => {
	await signIn(page, forumEmail());
	await page.goto('/forum');
	await page.getByRole('button', { name: 'Say you are 18 or over' }).tap();
	await sayAdult(page);
	await page.getByRole('button', { name: 'New post' }).tap();
	await page.getByRole('dialog', { name: 'Rules' }).getByRole('button', { name: 'Accept' }).tap();
	const form = page.getByRole('dialog', { name: 'New post' });
	await form.getByRole('combobox', { name: 'Board' }).tap();
	await page.getByRole('option', { name: 'App requests' }).tap();
	// What it asks for takes the place of a game.
	await expect(form.getByRole('combobox', { name: 'Game' })).toHaveCount(0);
	await expect(form.getByRole('combobox', { name: 'Ask for' })).toBeVisible();
	await form.getByRole('textbox', { name: 'Title' }).fill('More clocks');
	await form.getByRole('textbox', { name: 'Post' }).fill('Two at once.');
	await expect(form.getByRole('button', { name: 'Post', exact: true })).toBeEnabled();
	await form.getByText('Keep it between me and the admins').tap();
	await toFormEnd(form);
	await expectNothingCovered(page);
	await form.getByRole('button', { name: 'Send' }).tap();
	await expect(page).toHaveURL(/\/forum\/request\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('More clocks');
});

test('feedback from the board carries its script, for its sender and the admins to open', async ({
	page
}) => {
	// Trevor, 2026-10-22: "if submitting report from a script, we should include the script".
	const title = `From a script ${Date.now()}`;
	await signIn(page, `scripted-${Date.now()}@example.com`);
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await openFeedback(page);

	const form = page.getByRole('dialog', { name: 'Feedback' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Post' }).fill('The Chef counts wrong.');
	await expect(form.getByLabel('Include the script')).toBeChecked();
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(page.getByTestId('report-script')).toHaveText('Trouble Brewing');
	await closeSent(page);
	await form.getByRole('button', { name: 'Send' }).tap();
	await openFromBoard(page);

	// Its sender opens the script from the request, as its JSON; the game itself never goes.
	const sent = page.getByTestId('request-sent');
	await expect(sent.getByRole('button', { name: 'Open game' })).toHaveCount(0);
	await sent.getByRole('button', { name: 'Trouble Brewing' }).tap();
	const json = page.getByRole('dialog', { name: 'Trouble Brewing' });
	await expect(json).toContainText('washerwoman');
	await expect(json).not.toContainText('Seat');
});

test('feedback sent mid-game can carry the game, which opens as a copy to step through', async ({
	page
}) => {
	// Trevor, 2026-10-30: "allow sending the file, even if mid-game. so we can exactly walk through".
	const title = `With the game ${Date.now()}`;
	await signIn(page, `gamefile-${Date.now()}@example.com`);
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	const sentFrom = page.url();
	await openFeedback(page);

	const form = page.getByRole('dialog', { name: 'Feedback' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Post' }).fill('The Chef counts wrong.');
	// It holds the players' names and notes, so it goes only when turned on.
	const include = form.getByLabel('Include this game');
	await expect(include).not.toBeChecked();
	// The whole row is the switch's tap target.
	await form.getByText('Include this game', { exact: true }).tap();
	await expect(include).toBeChecked();
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(page.getByTestId('report-game')).toHaveText('Trouble Brewing');
	await closeSent(page);
	await form.getByRole('button', { name: 'Send' }).tap();
	await openFromBoard(page);

	// Its sender (and the admins) open it as a game of their own, never replacing the original.
	const actions = page.getByTestId('request-sent');
	await expect(actions.getByRole('button', { name: 'Download game' })).toBeVisible();
	await actions.getByRole('button', { name: 'Open game' }).tap();
	await expect(page).toHaveURL(/\/game\/[^/#]+$/);
	expect(page.url()).not.toBe(sentFrom);
	await expect(page.getByTestId('seat')).toHaveCount(8);
});

test('the Library script popup has Submit feedback, and the player view reports its script', async ({
	page
}) => {
	// Trevor, 2026-10-23: "add report button to those screens" (their script covers the footer).
	const script = [{ id: '_meta', name: 'Storm Front', author: 'Trevor' }, 'washerwoman', 'imp'];
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(script))
	});
	const pane = page.getByRole('dialog', { name: 'Storm Front' });
	const report = await itemAction(pane, 'Submit feedback');
	expect((await report.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await report.tap();
	const form = page.getByRole('dialog', { name: 'Feedback' });
	// It asks for a fix, titled with the script, the script going with it.
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('Storm Front: ');
	await expect(form.getByRole('combobox', { name: 'Ask for' })).toContainText('A fix');
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(page.getByTestId('report-script')).toHaveText('Storm Front');
	await closeSent(page);
	await form.getByRole('button', { name: 'Cancel' }).tap();

	// The player view needs none of its own: the menu's Submit feedback takes its script too.
	await page.goto('/play');
	await expect(page.getByRole('main').getByRole('button', { name: 'Submit feedback' })).toHaveCount(
		0
	);
	// The form takes the script on screen as it opens, so the script has to be on screen first.
	await expect(page.getByRole('main').getByText('Storm Front').first()).toBeVisible();
	await openFeedback(page);
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(page.getByTestId('report-script')).toHaveText('Storm Front');
});
