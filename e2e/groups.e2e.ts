import { expect, test } from '@playwright/test';
import { signedIn } from './friends.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { theMenu } from './shell.ts';

// Groups (plan M119; Trevor, 2026-12-18): people start groups apart from friends, the owner
// approves who joins, and a game shown in a group can be joined from it with no code or
// invite. Each group has its own page (Trevor picked option B).
test('a group approves who joins and shows the games started in it', async ({ browser }) => {
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');

	// Ann starts the group from Groups in the menu; its own page opens, its code under Share.
	await ann.page.goto('/');
	await (await theMenu(ann.page)).getByRole('link', { name: 'Groups' }).tap();
	await expect(ann.page).toHaveURL(/\/groups$/);
	await expect(ann.page.getByTestId('groups-none')).toBeVisible();
	await ann.page.getByRole('button', { name: 'Add a group' }).tap();
	await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
	const form = ann.page.getByRole('dialog', { name: 'New group' });
	await form.getByLabel('Name').fill('Board Game Cafe');
	await form.getByRole('button', { name: 'Create' }).tap();
	await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
	await expect(ann.page.getByRole('heading', { name: 'Board Game Cafe', level: 1 })).toBeVisible();
	const groupPage = ann.page.url();
	await ann.page.getByRole('button', { name: 'Share' }).tap();
	const share = ann.page.getByRole('dialog', { name: 'Share' });
	const shown = share.getByTestId('share-code');
	await expect(shown).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
	const code = (await shown.textContent())!;
	await share.getByRole('button', { name: 'Close' }).tap();

	// Bob asks with the code, typed in lower case, and waits for Ann.
	await bob.page.goto('/groups');
	await bob.page.getByRole('button', { name: 'Add a group' }).tap();
	await bob.page.getByRole('menuitem', { name: 'Join a group' }).tap();
	const join = bob.page.getByRole('dialog', { name: 'Join a group' });
	await join.getByLabel('Join code').fill(code.toLowerCase());
	await join.getByRole('button', { name: 'Ask to join' }).tap();
	await expect(join).toBeHidden();
	const bobRow = bob.page.getByTestId('groups').getByRole('listitem');
	await expect(bobRow).toContainText('Waiting for the owner to approve');
	await expect(bobRow.getByRole('button', { name: 'Cancel request' })).toBeVisible();

	// Ann sees the request on Groups and approves it on the group's page.
	await ann.page.goto('/groups');
	const annRow = ann.page.getByTestId('groups').getByRole('listitem');
	await expect(annRow).toContainText('Requests: 1');
	await annRow.getByRole('button', { name: 'Open' }).tap();
	const requests = ann.page.getByTestId('group-requests').getByRole('listitem');
	await expect(requests).toContainText(bob.username);
	await requests.getByRole('button', { name: 'Approve' }).tap();
	await expect(ann.page.getByTestId('group-requests-none')).toBeVisible();
	const members = ann.page.getByTestId('group-members').getByRole('listitem');
	await expect(members).toHaveCount(2);

	// Bob is in: the group's page, no games yet, and his own switch for notifications, off.
	await bob.page.reload();
	await expect(bobRow).toContainText('Members: 2');
	await bobRow.getByRole('button', { name: 'Open' }).tap();
	await expect(bob.page.getByTestId('group-games-none')).toBeVisible();
	await expect(
		bob.page.getByRole('checkbox', { name: 'Notify me of new games' })
	).not.toBeChecked();

	// Ann shows her next game in the group from New game, which remembers the switch.
	await ann.page.goto('/new');
	await chooseScript(ann.page, 'Trouble Brewing');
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
		await expect(game).toContainText(`Storyteller: ${ann.username}`, { timeout: 2000 });
	}).toPass();
	await game.getByRole('link', { name: 'Join' }).tap();
	await expect(bob.page).toHaveURL(/\/join#\w+$/);

	await ann.page.goto('/new');
	await expect(showIn).toBeChecked();

	// Ann removes Bob, whose Groups then has none.
	await ann.page.goto(groupPage);
	await ann.page.getByRole('button', { name: `Remove ${bob.username} from the group` }).tap();
	await expect(members).toHaveCount(1);
	await bob.page.goto('/groups');
	await expect(bob.page.getByTestId('groups-none')).toBeVisible();
});

test('signed out, Groups asks to sign in', async ({ page }) => {
	await page.goto('/groups');
	await expect(page.getByRole('heading', { name: 'Groups', level: 1 })).toBeVisible();
	await expect(page.getByText('Sign in to start or join groups.')).toBeVisible();
});
