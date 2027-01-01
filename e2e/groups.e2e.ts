import { expect, test, type Page } from '@playwright/test';
import { befriend, signedIn, unique } from './friends.ts';
import { openPlace, toPlaces } from './group-page.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { menuAt, goTo } from './shell.ts';
import { accountMade, signInWithCode } from './sign-in.ts';
import { pageAction } from './page-actions.ts';

// Groups (plan M119; Trevor, 2026-12-18): people start groups apart from friends, the owner
// approves who joins, and a game shown in a group can be joined from it with no code or
// invite. Each group has its own page (Trevor picked option B).
test('a group approves who joins and shows the games started in it', async ({ browser }) => {
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');

	// Ann starts the group from Groups in the menu; its own page opens, its code under Share.
	await ann.page.goto('/');
	await goTo(ann.page, 'Social', 'Groups');
	await expect(ann.page).toHaveURL(/\/groups$/);
	await expect(ann.page.getByTestId('groups-none')).toBeVisible();
	await ann.page.getByRole('button', { name: 'Add group' }).tap();
	await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
	const form = ann.page.getByRole('dialog', { name: 'New group' });
	// The server turns a stopped word down, and the name stays to be changed.
	await form.getByLabel('Name').fill('Porn Cafe');
	await form.getByRole('button', { name: 'Create' }).tap();
	const stopped = ann.page.getByRole('dialog', { name: "You can't send that" });
	await expect(stopped.getByTestId('stopped-word')).toContainText('“Porn”');
	await stopped.getByRole('button', { name: 'Close' }).last().tap();
	await expect(form.getByLabel('Name')).toHaveValue('Porn Cafe');
	await form.getByLabel('Name').fill('Board Game Cafe');
	await form.getByRole('button', { name: 'Create' }).tap();
	await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
	await expect(ann.page.getByRole('heading', { name: 'Board Game Cafe', level: 2 })).toBeVisible();
	const groupPage = ann.page.url();
	await ann.page.getByRole('button', { name: 'Share' }).tap();
	const share = ann.page.getByRole('dialog', { name: 'Share' });
	const shown = share.getByTestId('share-code');
	await expect(shown).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
	const code = (await shown.textContent())!;
	await share.getByRole('button', { name: 'Close' }).tap();

	// Ann sets the group's rules from a template (plan M128; Trevor, 2026-12-18: rules people
	// accept before they join, with templates to start from).
	await openPlace(ann.page, 'About and rules');
	await expect(ann.page.getByTestId('group-rules-none')).toBeVisible();
	await ann.page.getByRole('button', { name: 'Edit rules' }).tap();
	const editRules = ann.page.getByRole('dialog', { name: 'Group rules' });
	await editRules.getByRole('combobox', { name: 'Start from a template' }).tap();
	await ann.page.getByRole('option', { name: 'Fair play', exact: true }).tap();
	await expect(editRules.getByLabel('Rules', { exact: true })).toHaveValue(/^Lying is part/);
	await editRules.getByRole('button', { name: 'Save' }).tap();
	await expect(editRules).toBeHidden();
	await expect(ann.page.getByTestId('join-rules')).toContainText(
		'Play to win, and lose with grace.'
	);

	// Bob asks with the code, typed in lower case, accepts the rules (option A picked
	// 2026-12-19: a Rules sheet at the moment of joining) and waits for Ann.
	await bob.page.goto('/groups');
	await bob.page.getByRole('button', { name: 'Add group' }).tap();
	await bob.page.getByRole('menuitem', { name: 'Join a group' }).tap();
	const join = bob.page.getByRole('dialog', { name: 'Join a group' });
	await join.getByLabel('Join code').fill(code.toLowerCase());
	await join.getByRole('button', { name: 'Next' }).tap();
	const rules = bob.page.getByRole('dialog', { name: 'Rules' });
	// Who runs it shows before asking, so a copy of the name can be told apart.
	await expect(rules).toContainText(`Board Game Cafe · Owner: ${ann.username}`);
	await expect(rules.getByTestId('join-rules')).toContainText('Play to win, and lose with grace.');
	await rules.getByRole('button', { name: 'Accept and ask to join' }).tap();
	await expect(rules).toBeHidden();
	await expect(join).toBeHidden();
	const bobRow = bob.page.getByTestId('groups').getByRole('listitem');
	await expect(bobRow).toContainText('Waiting for the owner to approve');
	await expect(bobRow.getByRole('button', { name: 'Cancel request' })).toBeVisible();

	// Ann sees the request on Groups and approves it on the group's page.
	await ann.page.goto('/groups');
	const annRow = ann.page.getByTestId('groups').getByRole('listitem');
	await expect(annRow).toContainText('Requests: 1');
	await annRow.getByRole('button', { name: 'Open' }).tap();
	await openPlace(ann.page, 'About and rules');
	const requests = ann.page.getByTestId('group-requests').getByRole('listitem');
	await expect(requests).toContainText(bob.username);
	// Counted beside Groups in the owner's menu.
	const count = (await menuAt(ann.page, 'Social')).getByTestId('groups-count');
	await expect(count).toHaveText('1');
	await ann.page.keyboard.press('Escape');
	await requests.getByRole('button', { name: 'Approve' }).tap();
	await expect(ann.page.getByTestId('group-requests-none')).toBeVisible();
	const members = ann.page.getByTestId('group-members').getByRole('listitem');
	await expect(members).toHaveCount(2);

	// Bob is in: the group's page, no games yet, and his own switch for notifications, off.
	await bob.page.reload();
	await expect(bobRow).toContainText('Members: 2');
	await bobRow.getByRole('button', { name: 'Open' }).tap();
	await openPlace(bob.page, 'About and rules');
	await expect(bob.page.getByTestId('join-rules')).toContainText('Play to win');
	await openPlace(bob.page, 'Games and polls');
	await expect(bob.page.getByTestId('group-games-none')).toBeVisible();
	await expect(
		bob.page.getByRole('checkbox', { name: 'Notify me of new games' })
	).not.toBeChecked();

	// Ann shows her next game in the group from New game, which remembers the switch.
	await ann.page.goto('/new-game');
	await chooseScript(ann.page, 'First Round');
	const showIn = ann.page.getByRole('checkbox', { name: 'Show in Board Game Cafe' });
	await expect(showIn).not.toBeChecked();
	await ann.page.getByText('Show in Board Game Cafe', { exact: true }).tap();
	await expect(showIn).toBeChecked();
	await ann.page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(ann.page);

	// Bob joins it from the group: no code, no invite.
	const game = bob.page.getByTestId('group-games').getByRole('listitem');
	await expect(async () => {
		await bob.page.reload();
		await openPlace(bob.page, 'Games and polls');
		await expect(game).toContainText(`Storyteller: ${ann.username}`, { timeout: 2000 });
	}).toPass();
	await game.getByRole('link', { name: 'Join' }).tap();
	await expect(bob.page).toHaveURL(/\/join-game#\w+$/);

	await ann.page.goto('/new-game');
	await expect(showIn).toBeChecked();

	// Ann renames it.
	await ann.page.goto(groupPage);
	await (await pageAction(ann.page, 'Rename group')).tap();
	const renaming = ann.page.getByRole('dialog', { name: 'Rename group' });
	await expect(renaming.getByLabel('Name')).toHaveValue('Board Game Cafe');
	await renaming.getByLabel('Name').fill('Lantern Street');
	await renaming.getByRole('button', { name: 'Save' }).tap();
	await expect(ann.page.getByRole('heading', { name: 'Lantern Street', level: 2 })).toBeVisible();

	// Ann makes Bob the owner (Trevor, 2026-12-22: "new group owners") and stays in it.
	await ann.page.goto(groupPage);
	await openPlace(ann.page, 'About and rules');
	await ann.page.getByRole('button', { name: `Actions for ${bob.username}` }).tap();
	await ann.page.getByRole('menuitem', { name: 'Make owner' }).tap();
	await ann.page
		.getByRole('alertdialog', { name: `Make ${bob.username} the owner?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(ann.page.getByTestId('group-members')).toHaveCount(0);

	// Bob leaves: he is told Ann takes over, and the group carries on with her.
	await bob.page.goto(groupPage);
	await openPlace(bob.page, 'About and rules');
	await expect(bob.page.getByTestId('group-members').getByRole('listitem')).toHaveCount(2);
	await (await pageAction(bob.page, 'Leave group')).tap();
	const leaving = bob.page.getByRole('alertdialog', { name: 'Leave Lantern Street?' });
	await expect(leaving).toContainText(`${ann.username} becomes the owner.`);
	await leaving.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bob.page.getByTestId('groups-none')).toBeVisible();
	await ann.page.reload();
	await openPlace(ann.page, 'About and rules');
	await expect(members).toHaveCount(1);
	await expect(members).toContainText(ann.username);
});

test('a group link asks an account without a username for one before it joins', async ({
	browser
}) => {
	const ann = await signedIn(browser, 'ann');
	await ann.page.goto('/groups');
	await ann.page.getByRole('button', { name: 'Add group' }).tap();
	await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
	const form = ann.page.getByRole('dialog', { name: 'New group' });
	await form.getByLabel('Name').fill('Board Game Cafe');
	await form.getByRole('button', { name: 'Create' }).tap();
	await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
	const code = ann.page.url().slice(-8);

	const context = await browser.newContext(test.info().project.use);
	const page = await context.newPage();
	const part = () => Math.floor(Math.random() * 254) + 1;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
	await page.goto(`/groups#group=${code}`);
	const email = `${unique('cat')}@example.com`;
	await accountMade(page, email);
	await signInWithCode(page, email);

	// Cancelling the username leaves the group alone; Join a group asks again.
	const naming = page.getByRole('dialog', { name: 'Change username' });
	await naming.getByRole('button', { name: 'Cancel' }).tap();
	await expect(naming).toBeHidden();
	const join = page.getByRole('dialog', { name: 'Join a group' });
	await expect(join).toHaveCount(0);
	await page.getByRole('button', { name: 'Add group' }).tap();
	await page.getByRole('menuitem', { name: 'Join a group' }).tap();
	const cat = unique('cat');
	await naming.getByLabel('Username').fill(cat);
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await join.getByLabel('Join code').fill(code);
	await join.getByRole('button', { name: 'Next' }).tap();
	const asking = page.getByRole('alertdialog', { name: 'Ask to join Board Game Cafe?' });
	await expect(asking).toContainText(`Owner: ${ann.username}. Members: 1.`);
	await asking.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('groups')).toContainText('Waiting for the owner to approve');
	await ann.page.reload();
	await openPlace(ann.page, 'About and rules');
	await expect(ann.page.getByTestId('group-requests')).toContainText(cat);
});

test('signed out, Groups asks to sign in', async ({ page }) => {
	await page.goto('/groups');
	await expect(page).toHaveURL(/\/sign-in#\/groups$/);
	await expect(page.getByText('Sign in to start or join groups.')).toBeVisible();
});

// Polls on a group's page (Trevor picked them, 2026-12-22): nights to switch on, and the one
// most picked is scheduled from there.
test('a group votes on a night in a poll and schedules the one that won', async ({ browser }) => {
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	const send = (page: Page, path: string, data: object) =>
		page.request.post(`/api/friends/groups/${path}`, {
			headers: { Origin: new URL(page.url()).origin },
			data
		});
	const made = await send(ann.page, 'create', { name: 'Board Game Cafe' });
	const { code } = (await made.json()) as { code: string };
	await send(bob.page, 'join', { code });
	const members = await send(ann.page, 'members', { code });
	const { requests } = (await members.json()) as { requests: { id: string }[] };
	await send(ann.page, 'approve', { code, id: requests[0].id });

	await ann.page.goto(`/groups/${code}`);
	await openPlace(ann.page, 'Games and polls');
	await expect(ann.page.getByTestId('group-polls-none')).toBeVisible();
	await ann.page.getByRole('button', { name: 'New poll' }).tap();
	const form = ann.page.getByRole('dialog', { name: 'New poll' });
	const postIt = form.getByRole('button', { name: 'Post poll' });
	await expect(postIt).toBeDisabled();
	await form.getByLabel('Question').fill('Which night works?');
	// Three nights to start with; one fewer, one more.
	await form.getByRole('button', { name: 'Remove answer 3' }).tap();
	await expect(form.getByRole('button', { name: 'Remove answer 2' })).toBeDisabled();
	await form.getByRole('button', { name: 'Add a time' }).tap();
	await postIt.tap();
	await expect(form).toBeHidden();

	// Everyone sees the counts; the leader can be scheduled once somebody picked.
	const annPoll = ann.page.getByTestId('poll');
	await expect(annPoll).toContainText(`${ann.username} · 0 of 2 voted`);
	await expect(annPoll.getByRole('checkbox')).toHaveCount(3);
	await expect(annPoll.getByRole('button', { name: 'Schedule' })).toBeDisabled();
	await annPoll.getByRole('listitem').nth(1).locator('label').tap();
	await expect(annPoll).toContainText('1 of 2 voted');

	await bob.page.goto(`/groups/${code}`);
	await openPlace(bob.page, 'Games and polls');
	const bobPoll = bob.page.getByTestId('poll');
	await bobPoll.getByRole('listitem').nth(1).locator('label').tap();
	await expect(bobPoll).toContainText('2 of 2 voted');
	await expect(bobPoll.getByTestId('poll-picks')).toHaveText(['0', '2', '0']);
	await expect(bobPoll.getByRole('button', { name: 'Close poll' })).toHaveCount(0);

	// Schedule opens the usual form on the winning night, in this group.
	await bobPoll.getByRole('button', { name: /^Schedule / }).tap();
	const schedule = bob.page.getByRole('dialog', { name: 'Schedule a game' });
	await expect(schedule.getByRole('combobox', { name: 'Visibility' })).toContainText(
		'Board Game Cafe'
	);
	await schedule.getByRole('button', { name: 'Cancel' }).tap();

	// Ann closes it: the result stays, nobody can vote, and then she deletes it.
	await annPoll.getByRole('button', { name: 'Close poll' }).tap();
	await ann.page
		.getByRole('alertdialog', { name: 'Close this poll?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(annPoll).toContainText('2 of 2 voted · ended');
	await expect(annPoll.getByRole('checkbox').first()).toBeDisabled();
	await annPoll.getByRole('button', { name: 'Delete poll' }).tap();
	await ann.page
		.getByRole('alertdialog', { name: 'Delete this poll?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(ann.page.getByTestId('group-polls-none')).toBeVisible();
});

// Trevor (2026-12-28): "make it more difficult to delete a group, ie/ have the type the name of
// the group? mark in red, etc."
test("a group's Back stays in the tab, and its owner types its name to delete it", async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'ann');
	await page.request.post('/api/friends/groups/create', {
		headers: { Origin: new URL(page.url()).origin },
		data: { name: 'Board Game Cafe' }
	});
	await page.goto('/groups');
	const open = page.getByTestId('groups').getByRole('button', { name: 'Open' });
	await open.tap();
	await toPlaces(page);
	// Trevor (2026-12-28): "pressing back from a group page reopens the app in a new page".
	await page
		.getByRole('navigation', { name: 'Board Game Cafe' })
		.getByRole('link', { name: 'Groups' })
		.tap();
	await expect(page).toHaveURL(/\/groups$/);
	expect(page.context().pages()).toHaveLength(1);
	await open.tap();
	const choose = async (name: string) => {
		await (await pageAction(page, name)).tap();
	};
	// The only member leaving deletes it too.
	await choose('Leave group');
	const leaving = page.getByRole('alertdialog', { name: 'Leave Board Game Cafe?' });
	await expect(leaving.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await leaving.getByRole('button', { name: 'Cancel' }).tap();

	await choose('Delete group');
	const sure = page.getByRole('alertdialog', { name: 'Delete Board Game Cafe?' });
	const confirm = sure.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await sure.getByRole('textbox').fill('Board Game');
	await expect(confirm).toBeDisabled();
	await sure.getByRole('textbox').fill('board game cafe');
	await confirm.tap();
	await expect(page).toHaveURL(/\/groups$/);
	await expect(page.getByTestId('groups-none')).toBeVisible();
});

test('one press in the Room asks friends and a group for more players', async ({ browser }) => {
	test.slow();
	const ann = await signedIn(browser, 'short');
	const bob = await signedIn(browser, 'spare');
	await befriend(ann, bob);
	// The group is made behind the screens: the test above covers joining one.
	const send = async (page: Page, path: string, data: object) => {
		const answer = await page.request.post(`/api/friends/groups/${path}`, {
			headers: { Origin: new URL(page.url()).origin },
			data
		});
		expect(answer.ok()).toBe(true);
		return answer.json();
	};
	const { code } = await send(ann.page, 'create', { name: 'Lantern Street' });
	await send(bob.page, 'join', { code });
	const { requests } = await send(ann.page, 'members', { code });
	await send(ann.page, 'approve', { code, id: requests[0].id });

	// The Room asks a name of a device that has none.
	await ann.page.addInitScript(() =>
		localStorage.setItem('grim-games-room-name', JSON.stringify('Ann'))
	);
	await ann.page.goto('/');
	await ann.page.getByRole('main').getByRole('link', { name: 'Create room' }).tap();
	const ask = ann.page.getByTestId('room-ask');
	await ask.tap();
	const dialog = ann.page.getByRole('dialog', { name: 'Need more players?' });
	await expect(dialog.getByRole('checkbox', { name: 'Invite 1 friend' })).toBeChecked();
	await expect(dialog.getByRole('checkbox', { name: 'Lantern Street' })).toBeChecked();
	await dialog.getByRole('button', { name: 'Ask', exact: true }).tap();
	await expect(dialog).toBeHidden();
	await expect(ask).toHaveText('Asked');
	await expect(ask).toBeDisabled();

	await bob.page.goto('/friends');
	await expect(bob.page.getByRole('main')).toContainText(ann.username);
	await expect(
		bob.page.getByRole('main').getByRole('link', { name: 'Join' }).first()
	).toBeVisible();
	await bob.page.goto('/groups');
	await bob.page.getByTestId('groups').getByRole('button', { name: 'Open' }).tap();
	await openPlace(bob.page, 'Games and polls');
	await expect(bob.page.getByTestId('group-games')).toContainText('Needs players');
});
