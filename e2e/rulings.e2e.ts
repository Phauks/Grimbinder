import { expect, test, type Page } from '@playwright/test';
import { adult, befriend, liveRoom, sayAdult, signedIn } from './friends.ts';
import { menuAt } from './shell.ts';
import { paneButton } from './players.ts';
import { signInWithCode } from './sign-in.ts';

// Asking for a ruling during a game (plan M159, Trevor 2026-12-23: "make sure people sign off, and
// storytellers should choose who it goes out to"). Who may be asked and who sees what is in
// worker/rulings/rulings.test.ts; these are the screens.

/** Opens a view of the Storyteller's pane: in the rail beside the board, under its subject on a phone. */
async function paneView(page: Page, view: string, subject: string) {
	const tab = page.getByRole('tab', { name: new RegExp(`^${view}`) });
	const bar = page.getByRole('tab', { name: new RegExp(`^${subject}`) });
	await expect(tab.or(bar).first()).toBeVisible();
	if (!(await tab.isVisible())) await bar.tap();
	await tab.tap();
}

/** Says which game you know, the first thing "Who can ask me" asks. */
async function knowClocktower(page: Page) {
	const games = page.getByTestId('who-can-ask').getByRole('combobox', { name: 'Games I know' });
	await expect(games).toHaveText('Choose games');
	await games.tap();
	await page.getByRole('option', { name: 'Last Orders' }).tap();
	await page.keyboard.press('Escape');
	await expect(games).toHaveText('Last Orders');
}

test('a Storyteller asks a friend who said yes, and rules on the answer', async ({ browser }) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	await befriend(ann, bob);
	const { board } = await liveRoom(ann.page);
	await ann.page.goto(board);

	// Nobody has said yes, so there is nobody to pick.
	await paneView(ann.page, 'Rulings', 'More');
	const pane = ann.page.getByTestId('pane-rulings');
	await pane.getByLabel('Question', { exact: true }).fill('A dead player nominates. Allowed?');
	await expect(pane.getByRole('button', { name: 'Ask', exact: true })).toBeDisabled();
	const people = ann.page.getByRole('dialog', { name: 'Choose people' });
	await pane.getByTestId('ruling-choose-people').tap();
	await expect(people).toContainText('None of your friends or groups are taking questions yet.');
	await people.getByRole('button', { name: 'Cancel' }).tap();

	// Bob says yes to friends on his own page.
	await bob.page.goto('/rulings');
	const who = bob.page.getByTestId('who-can-ask');
	await expect(who.getByRole('checkbox', { name: 'Friends' })).not.toBeChecked();
	await who.getByText('Friends', { exact: true }).tap();
	await expect(who.getByRole('checkbox', { name: 'Friends' })).toBeChecked();

	// He hasn't said which games he knows, so he isn't listed yet, and his page asks him again.
	await pane.getByTestId('ruling-choose-people').tap();
	await expect(people).toContainText('Only people who know Last Orders are listed.');
	await expect(people).toContainText('None of your friends or groups are taking questions yet.');
	await people.getByRole('button', { name: 'Cancel' }).tap();
	await bob.page.reload();
	await expect(who.getByRole('checkbox', { name: 'Friends' })).toBeChecked();
	await knowClocktower(bob.page);
	await bob.page.reload();
	await expect(bob.page.getByTestId('rulings-inbox')).toBeVisible();
	await expect(who).toHaveCount(0);

	// Now Ann can pick Bob, who isn't ticked until she does it.
	await pane.getByTestId('ruling-choose-people').tap();
	const tick = people.getByRole('checkbox', { name: `Ask ${bob.username}` });
	await expect(tick).not.toBeChecked();
	await tick.tap();
	await people.getByRole('button', { name: 'Done' }).tap();
	const grim = pane.getByRole('checkbox', { name: 'Share Storyteller View' });
	await expect(grim).not.toBeChecked();
	await pane.getByText('Share Storyteller View', { exact: true }).tap();
	await expect(grim).toBeChecked();
	await pane.getByRole('button', { name: 'Ask 1 person' }).tap();
	const open = pane.getByTestId('open-ruling');
	await expect(open).toContainText('Asked 1 person');
	await expect(open.getByTestId('ruling-no-answers')).toBeVisible();

	// Bob sees it counted in the menu, and the board with its seats numbered.
	await bob.page.goto('/');
	const menu = await menuAt(bob.page, 'Social');
	await expect(menu.getByTestId('rulings-count')).toHaveText('1');
	await menu.getByRole('link', { name: /^Rulings/ }).tap();
	const inbox = bob.page.getByTestId('rulings-inbox');
	const question = inbox.getByTestId('received-ruling');
	const row = inbox.getByRole('button', { name: /A dead player nominates/ });
	await expect(row).toBeVisible();
	if (!(await question.isVisible())) await row.tap();
	await expect(question).toContainText('First Round · ');
	await expect(
		question.getByTestId('ruling-board').getByText('Seat 1', { exact: true })
	).toBeVisible();
	// The table alone: the game's info names its Storyteller.
	await expect(question.getByTestId('script-title')).toHaveCount(0);
	const send = question.getByRole('button', { name: 'Send answer' });
	await expect(send).toBeDisabled();
	await question.getByText('No', { exact: true }).tap();
	await question.getByLabel('Why (optional)').fill('The dead can’t nominate.');
	await send.tap();
	await expect(row).toBeHidden();

	// Ann gets it without a reload, rules, and finds the ruling in the game's notes.
	const answer = open.getByTestId('ruling-answer');
	await expect(answer).toContainText('The dead can’t nominate.');
	await expect(answer).toContainText(bob.username);
	await open.getByRole('radiogroup').getByText(/^No/).tap();
	await open.getByRole('button', { name: 'Rule No' }).tap();
	await expect(pane.getByTestId('ask-ruling')).toBeVisible();
	await pane.getByRole('button', { name: /Asked before/ }).tap();
	await expect(pane).toContainText('Ruled No');
	await paneView(ann.page, 'Notes', 'Players');
	const notes = ann.page.getByTestId('game-notes');
	await expect(notes.getByRole('textbox', { name: 'Title' }).first()).toHaveValue('Ruling: No');

	await bob.page.getByRole('tab', { name: 'Answered' }).tap();
	await inbox.getByRole('button', { name: /A dead player nominates/ }).tap();
	await expect(question.getByTestId('how-ruled')).toHaveText('Ruled No');
});

// Trevor, 2026-12-25: "Rulings page should allow for general public as well", a switch of its own.
test('a Storyteller asks the general public, who are named only when they answer', async ({
	browser
}) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	await adult(ann.page);
	const text = `Does the Loner register as evil? ${bob.username}`;

	// Bob says yes, once he has said he is old enough.
	await bob.page.goto('/rulings');
	const open = bob.page.getByTestId('who-can-ask');
	const yes = open.getByRole('checkbox', { name: /^General public/ });
	await expect(yes).not.toBeChecked();
	await knowClocktower(bob.page);
	await open.getByText('General public', { exact: true }).tap();
	await sayAdult(bob.page);
	await expect(yes).toBeChecked();

	const { board } = await liveRoom(ann.page);
	await ann.page.goto(board);
	await paneView(ann.page, 'Rulings', 'More');
	const pane = ann.page.getByTestId('pane-rulings');
	await pane.getByLabel('Question', { exact: true }).fill(text);
	await pane.getByTestId('ruling-choose-people').tap();
	const people = ann.page.getByRole('dialog', { name: 'Choose people' });
	const tick = people.getByRole('checkbox', { name: 'Ask the general public' });
	await expect(tick).not.toBeChecked();
	await tick.tap();
	await expect(tick).toBeChecked();
	await expect(people).not.toContainText(bob.username);
	await people.getByRole('button', { name: 'Done' }).tap();
	await expect(pane.getByTestId('ruling-choose-people')).toHaveText('General public');
	await pane.getByRole('button', { name: /^Ask (up to )?\d+ (person|people)$/ }).tap();
	const asked = pane.getByTestId('open-ruling');
	await expect(asked).toContainText(/Asked \d+ (person|people)/);
	await expect(asked.getByTestId('ruling-no-answers')).toBeVisible();

	await bob.page.goto('/rulings');
	const inbox = bob.page.getByTestId('rulings-inbox');
	const question = inbox.getByTestId('received-ruling');
	const row = inbox.getByRole('button', { name: text });
	await expect(row).toBeVisible();
	if (!(await question.isVisible())) await row.tap();
	await expect(question).toContainText('General public · First Round');
	await expect(question).toContainText(ann.username);
	await question.getByText('Yes', { exact: true }).tap();
	await question.getByRole('button', { name: 'Send answer' }).tap();
	await expect(asked.getByTestId('ruling-answer')).toContainText(bob.username);

	// Off again, from the gear.
	await bob.page.getByRole('button', { name: 'Who can ask me' }).tap();
	await open.getByText('General public', { exact: true }).tap();
	await expect(yes).not.toBeChecked();
});

test('signed out during a game, Rulings signs in and comes back to the board', async ({ page }) => {
	const { board } = await liveRoom(page);
	await page.goto(board);
	await paneView(page, 'Rulings', 'More');
	const pane = page.getByTestId('pane-rulings');
	await expect(pane).toContainText('Sign in to ask how others would rule');
	await pane.getByRole('button', { name: 'Sign in' }).tap();
	await expect(page).toHaveURL(/\/sign-in#\/game\//);
	const email = `rulings-${crypto.randomUUID().slice(0, 12)}@example.com`;
	// The question about this device's data waits until the game is left.
	await signInWithCode(page, email, page, undefined, { joins: false });
	await expect(page).toHaveURL(new RegExp(`${board}$`));
	await expect(pane.getByLabel('Question', { exact: true })).toBeVisible();
});

// Trevor, 2026-12-31, picked "Six tiles": yes or no, text, a number, a player, a character, a list.
test('a Storyteller chooses what a question may be answered with', async ({ browser }) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	await befriend(ann, bob);
	await bob.page.goto('/rulings');
	await knowClocktower(bob.page);
	const who = bob.page.getByTestId('who-can-ask');
	await who.getByText('Friends', { exact: true }).tap();
	await expect(who.getByRole('checkbox', { name: 'Friends' })).toBeChecked();

	const { board } = await liveRoom(ann.page);
	await ann.page.goto(board);
	await paneView(ann.page, 'Rulings', 'More');
	const pane = ann.page.getByTestId('pane-rulings');
	const kinds = pane.getByTestId('ruling-kind');
	const kind = (name: string) => kinds.getByRole('radio', { name, exact: true });
	await expect(kind('Yes or no')).toBeChecked();

	// Your own list needs two answers, and Cancel leaves the kind as it was.
	const own = ann.page.getByRole('dialog', { name: 'Your own list' });
	await kinds.getByText('Your own list').tap();
	await own.getByRole('textbox', { name: 'Answer 1' }).fill('Both die');
	await expect(own.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await own.getByRole('button', { name: 'Cancel' }).tap();
	await expect(kind('Yes or no')).toBeChecked();
	await kinds.getByText('Your own list').tap();
	await own.getByRole('textbox', { name: 'Answer 1' }).fill('Both die');
	await own.getByRole('textbox', { name: 'Answer 2' }).fill('Nobody dies');
	await own.getByRole('button', { name: 'Confirm' }).tap();
	await expect(kind('Your own list')).toBeChecked();
	// Its tile opens it again, as written.
	await kinds.getByText('Your own list').tap();
	await expect(own.getByRole('textbox', { name: 'Answer 2' })).toHaveValue('Nobody dies');
	await own.getByRole('button', { name: 'Cancel' }).tap();
	await expect(kind('Your own list')).toBeChecked();

	// A player, by seat: no names, and no characters while the board stays here.
	await kinds.getByText('A player').tap();
	await expect(kind('A player')).toBeChecked();
	await pane.getByLabel('Question', { exact: true }).fill('Who should learn it?');
	await pane.getByTestId('ruling-choose-people').tap();
	const people = ann.page.getByRole('dialog', { name: 'Choose people' });
	await people.getByRole('checkbox', { name: `Ask ${bob.username}` }).tap();
	await people.getByRole('button', { name: 'Done' }).tap();
	await pane.getByRole('button', { name: 'Ask 1 person' }).tap();

	const question = bob.page.getByTestId('received-ruling');
	const row = bob.page.getByRole('button', { name: /Who should learn it/ });
	await bob.page.goto('/rulings');
	await expect(row).toBeVisible();
	if (!(await question.isVisible())) await row.tap();
	const answer = question.getByRole('combobox', { name: 'Your answer' });
	await answer.tap();
	await expect(bob.page.getByRole('option').first()).toHaveText('Seat 1');
	await bob.page.getByRole('option', { name: 'Seat 3', exact: true }).tap();
	await question.getByRole('button', { name: 'Send answer' }).tap();

	// Ann rules from the same list, the answers given first.
	const open = pane.getByTestId('open-ruling');
	await expect(open.getByTestId('ruling-answer')).toContainText('Seat 3');
	await open.getByRole('combobox', { name: 'Your ruling' }).tap();
	await expect(ann.page.getByRole('option').first()).toContainText('Seat 3');
	await ann.page.getByRole('option', { name: /^Seat 3/ }).tap();
	await open.getByRole('button', { name: 'Rule Seat 3' }).tap();
	await expect(pane.getByTestId('ask-ruling')).toBeVisible();
	await expect(kind('Yes or no')).toBeChecked();
});

// Trevor, 2026-12-31: nobody had signed up, so his question had nowhere to go ("Both").
test('with nobody from the general public to ask, a question goes to the forum instead', async ({
	browser
}) => {
	test.slow();
	const { page } = await signedIn(browser, 'ann');
	await adult(page);
	// Other tests here sign people up on the same server.
	await page.route('**/api/rulings/people', (route) =>
		route.fulfill({ json: { friends: [], groups: [], public: 0 } })
	);
	const { board } = await liveRoom(page);
	await page.goto(board);
	await paneView(page, 'Rulings', 'More');
	const pane = page.getByTestId('pane-rulings');
	const question = pane.getByLabel('Question', { exact: true });
	const text = `Can the dead nominate? ${Date.now()}`;
	await question.fill(text);
	await pane.getByTestId('ruling-choose-people').tap();
	const people = page.getByRole('dialog', { name: 'Choose people' });
	await expect(people.getByRole('checkbox', { name: 'Ask the general public' })).toBeDisabled();
	await expect(people).toContainText(
		'Nobody from the general public is taking questions about Last Orders yet.'
	);
	await people.getByRole('button', { name: 'Post in the forum' }).tap();
	await expect(people).toBeHidden();

	const form = page.getByRole('dialog', { name: 'New post' });
	await expect(form.getByRole('combobox', { name: 'Board' })).toHaveText('Rulings');
	await expect(form.getByRole('combobox', { name: 'Game' })).toHaveText('Last Orders');
	await expect(form.getByLabel('Title')).toHaveValue(text);
	await expect(form).toContainText('Your players can read it too.');
	await form.getByRole('button', { name: 'Post' }).tap();
	await page.getByRole('dialog', { name: 'Rules' }).getByRole('button', { name: 'Accept' }).tap();
	await expect(form).toBeHidden();
	await expect(question).toHaveValue('');
	await page.getByRole('button', { name: 'Open', exact: true }).tap();
	// The game is still going on, so leaving it asks as always.
	const leave = page.getByRole('alertdialog', { name: 'Leave the game?' });
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/forum\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(text);
});

test('once a game ends, its Storyteller is asked once to take questions about it', async ({
	browser
}) => {
	test.slow();
	const { page } = await signedIn(browser, 'ann');
	const { board } = await liveRoom(page);
	await page.goto(board);
	const invite = page.getByTestId('ruling-invite');
	await expect(page.getByRole('button', { name: /^Seat 1/ }).first()).toBeVisible();
	await expect(invite).toHaveCount(0);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('button', { name: 'Confirm' }).tap();
	await expect(invite).toContainText('Take questions about Last Orders');
	// Yes covers every game they know, so with another one listed the card says that.
	const know = (games: string[]) =>
		page.request.post('/api/rulings/games', {
			headers: { Origin: new URL(page.url()).origin },
			data: { games }
		});
	expect((await know(['8jp6ct4jc3'])).ok()).toBe(true);
	await page.reload();
	await expect(invite).toContainText('Last Orders and your other games');
	expect((await know([])).ok()).toBe(true);
	await page.reload();
	await expect(invite).toContainText('Take questions about Last Orders');
	await invite.getByRole('button', { name: 'Yes, ask me' }).tap();
	await sayAdult(page);
	await expect(invite).toHaveCount(0);

	await page.goto('/rulings');
	await page.getByRole('button', { name: 'Who can ask me' }).tap();
	const who = page.getByTestId('who-can-ask');
	await expect(who.getByRole('combobox', { name: 'Games I know' })).toHaveText('Last Orders');
	const yes = who.getByRole('checkbox', { name: /^General public/ });
	await expect(yes).toBeChecked();
	// Off again, and it isn't asked twice about one game.
	await who.getByText('General public', { exact: true }).tap();
	await expect(yes).not.toBeChecked();
	await page.goto(board);
	await expect(page.getByRole('button', { name: /^Seat 1/ }).first()).toBeVisible();
	await expect(invite).toHaveCount(0);
});
