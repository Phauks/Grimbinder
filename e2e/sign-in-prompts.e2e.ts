import { expect, test, type Page } from '@playwright/test';
import { PRIVACY_VERSION } from '../src/lib/core/protocol/account/account-protocol.ts';
import { liveRoom, sayAdult } from './friends.ts';
import { itemAction, libraryItem } from './library-actions.ts';
import { sessionSection } from './players.ts';
import { goTo } from './shell.ts';
import { signInWithCode } from './sign-in.ts';

// Everything that needs an account goes to the one sign-in page and comes back (Trevor,
// 2026-12-24: "Whenever there is a requirement for a login page, make sure we route to the same
// page"; 2026-12-23: "eg friends sign in looks different from others").

const TITLE = 'Sign in or sign up';

/** Each page that needs an account, and what it says the account is for. */
const PAGES = {
	'/account': undefined,
	'/friends': 'Sign in to add friends.',
	'/groups': 'Sign in to start or join groups.',
	'/messages': 'Sign in to message friends.',
	'/forum': 'Sign in to read and write in the forum.',
	'/rulings': 'Sign in to ask how others would rule, and to answer them.',
	'/workshop/my-items': 'Sign in to see what you’ve published.',
	'/account/api-keys': 'Sign in to make API keys for apps, scripts and AI agents.',
	'/reports': 'Sign in to read reports.',
	'/accounts': 'Only admins can see accounts.',
	'/codes': 'Only admins can see codes.',
	'/codes/new-code': 'Only admins can see codes.',
	'/surveys': 'Only admins can see surveys.',
	'/surveys/new-survey': 'Only admins can see surveys.',
	'/live-games': 'Only admins can see live games.',
	'/game-history': 'Only admins can see the game history.',
	'/server': 'Only admins can see this page.',
	'/admin-log': 'Only admins can see the admin log.',
	'/team': 'Only admins can see the team.'
};

const ownNetwork = (page: Page) => {
	const address = `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`;
	return page.setExtraHTTPHeaders({ 'CF-Connecting-IP': address });
};
const email = () => `prompt-${crypto.randomUUID().slice(0, 12)}@example.com`;

/** The sign-in page, asked for by `from`. */
async function expectSignIn(page: Page, from: string) {
	await expect(page).toHaveURL((url) => url.pathname === '/sign-in' && url.hash === `#${from}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	await expect(page.getByTestId('sign-in').getByLabel('Email address')).toBeVisible();
}

test('every page that needs an account goes to the same sign-in page', async ({ page }) => {
	test.slow();
	const places = new Set<string>();
	for (const [path, reason] of Object.entries(PAGES)) {
		await page.goto(path);
		await expectSignIn(page, path);
		const card = page.getByTestId('sign-in');
		await expect(card.getByRole('heading', { name: TITLE }), path).toBeVisible();
		await expect(card.getByRole('button', { name: 'Next' }), path).toBeVisible();
		if (reason) await expect(card.getByText(reason), path).toBeVisible();
		const { x, y, width } = (await card.boundingBox())!;
		places.add([x, y, width].map(Math.round).join(' '));
	}
	expect([...places]).toHaveLength(1);
});

test('a page that needs an account opens once signed in, and Back leaves it', async ({ page }) => {
	await ownNetwork(page);
	await page.goto('/about');
	await goTo(page, 'Social', 'Friends');
	await expectSignIn(page, '/friends');
	await page.getByRole('button', { name: 'Back', exact: true }).tap();
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();

	await goTo(page, 'Social', 'Friends');
	await expectSignIn(page, '/friends');
	await signInWithCode(page, email());
	await expect(page).toHaveURL(/\/friends$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Friends' })).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(/\/about$/);
});

test('an action that needs an account goes on once signed in', async ({ page }) => {
	await ownNetwork(page);
	await page.goto('/join-game#public');
	const schedule = page.getByRole('tabpanel', { name: 'Public' }).getByTestId('schedule-game');
	await expect(page).toHaveTitle(/^Join Game/);
	await schedule.tap();
	await expectSignIn(page, '/join-game#public');
	await expect(page).toHaveTitle(/^Sign In/);
	// The page drawn over keeps the address it was on, and still says its own name.
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign In');
	// Without signing in, back where they were with nothing opened.
	await page.getByRole('button', { name: 'Back', exact: true }).tap();
	await expect(page).toHaveURL(/\/join-game#public$/);
	await expect(schedule).toBeFocused();
	await expect(page).toHaveTitle(/^Join Game/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Join Game');
	await expect(page.getByTestId('schedule-form')).toHaveCount(0);

	await schedule.tap();
	await expectSignIn(page, '/join-game#public');
	await signInWithCode(page, email());
	await expect(page.getByTestId('schedule-form')).toBeVisible();
	await expect(page).toHaveURL(/\/join-game#public$/);
});

test('signing in from a dialog comes back to it with what was typed', async ({ page }) => {
	await ownNetwork(page);
	await page.goto('/library');
	const script = [
		{ id: '_meta', name: 'Quiet Night' },
		'barkeep',
		'cardcounter',
		'folkhero',
		'outlaw'
	];
	await page.getByLabel('Script file').setInputFiles({
		name: 'quiet-night.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(script))
	});
	await (await itemAction(libraryItem(page, 'Quiet Night'), 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: 'Publish Quiet Night' });
	await publish.getByLabel('Name', { exact: true }).fill('A Quieter Night');
	await publish.getByRole('button', { name: 'Sign in' }).tap();
	await expect(page).toHaveURL(/\/sign-in#\/library/);
	await expect(publish).toBeHidden();

	await signInWithCode(page, email());
	// What the device had is offered to the account first.
	const asks = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await expect(asks).toBeHidden();
	await expect(publish.getByLabel('Name', { exact: true })).toHaveValue('A Quieter Night');
	await expect(publish.getByRole('button', { name: 'Sign in' })).toHaveCount(0);
	await expect(page).toHaveURL(/\/library/);
});

test('signing in during a game keeps the board, and what was open on it goes on', async ({
	page
}) => {
	test.slow();
	await ownNetwork(page);
	const { board } = await liveRoom(page);
	await page.goto(board);
	const seat = page.getByTestId('seat').first();
	await expect(seat).toBeVisible();
	const place = await seat.boundingBox();
	const listing = (await sessionSection(page, 'Online room')).getByRole('button', {
		name: 'Public listing'
	});
	await listing.tap();
	const dialog = page.getByRole('dialog', { name: 'Public listing' });
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	await dialog.getByLabel('Name').fill('Quiet Town');
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expectSignIn(page, board);
	// Never asked over a game what to add to the account, so nothing says the device has joined.
	await signInWithCode(page, email(), page, undefined, { joins: false });

	// Saving goes on by itself, first with the question public games ask everyone.
	await sayAdult(page);
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(new RegExp(`${board}$`));
	expect(await seat.boundingBox()).toEqual(place);
	await (
		await sessionSection(page, 'Online room')
	)
		.getByRole('button', { name: 'Public listing' })
		.tap();
	await expect(dialog.getByLabel('Name')).toHaveValue('Quiet Town');
	await expect(dialog.getByLabel('Name')).toBeEnabled();
});

test('the sign-in page loaded again still goes back to where it was asked for', async ({
	page
}) => {
	await ownNetwork(page);
	await page.goto('/groups');
	await expectSignIn(page, '/groups');
	await page.reload();
	await expectSignIn(page, '/groups');
	await signInWithCode(page, email());
	await expect(page).toHaveURL(/\/groups$/);
	await expect(page.getByRole('button', { name: 'Add group' })).toBeEnabled();
});

test('changed Terms are accepted wherever someone signs in', async ({ page }) => {
	await ownNetwork(page);
	await page.goto('/groups');
	const address = email();
	await signInWithCode(page, address);
	await expect(page.getByTestId('sign-in')).toBeHidden();
	const left = await page.evaluate(async () => {
		const headers = { 'Content-Type': 'application/json' };
		return (await fetch('/api/auth/sign-out', { method: 'POST', headers })).status;
	});
	expect(left).toBe(200);
	await page.goto('/groups');

	// The server's answer to an account that accepted an older version.
	await page.route(
		'**/api/auth/verify',
		(route) =>
			route.fulfill({
				status: 403,
				json: { error: 'Privacy', privacy: { version: PRIVACY_VERSION, creating: false } }
			}),
		{ times: 1 }
	);
	const signingIn = signInWithCode(page, address);
	const asks = page.getByRole('alertdialog');
	await asks
		.getByText('I’m 13 or over and accept the Terms and Privacy policy', { exact: true })
		.tap();
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await signingIn;
	await expect(page.getByTestId('sign-in')).toBeHidden();
	await expect(page.getByRole('button', { name: 'Add group' })).toBeEnabled();
});

test(
	'an account can be made while the app and the server have different policy versions',
	{
		tag: '@data-check'
	},
	async ({ page }) => {
		await ownNetwork(page);
		// A server updated before this app: it names a newer version than the form's own.
		const newer = '2999-01-01';
		const sent: unknown[] = [];
		await page.route('**/api/auth/verify', async (route) => {
			const body = route.request().postDataJSON();
			sent.push(body.acceptPrivacy);
			if (body.acceptPrivacy === newer)
				return route.continue({ postData: { ...body, acceptPrivacy: PRIVACY_VERSION } });
			return route.fulfill({
				status: 403,
				json: { error: 'Privacy', privacy: { version: newer, creating: true } }
			});
		});
		await page.goto('/groups');
		const signingIn = signInWithCode(page, email());
		const asks = page.getByRole('alertdialog');
		await asks
			.getByText('I’m 13 or over and accept the Terms and Privacy policy', { exact: true })
			.tap();
		await asks.getByRole('button', { name: 'Confirm' }).tap();
		expect(await signingIn).toBe('created');
		expect(sent).toEqual([PRIVACY_VERSION, newer]);
		await expect(page.getByTestId('sign-in')).toBeHidden();
	}
);
