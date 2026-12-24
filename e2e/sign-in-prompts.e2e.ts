import { expect, test, type Page } from '@playwright/test';
import { PRIVACY_VERSION } from '../src/lib/features/account/account-protocol.ts';
import { signInWithCode } from './sign-in.ts';

// Every place that asks someone to sign in looks the same (Trevor, 2026-12-23: "Make sure
// signing page is standard, eg friends sign in looks different from others").

const TITLE = 'Sign in or sign up';

/** Each page that needs an account, and what it says the account is for. */
const PAGES = {
	'/account': undefined,
	'/friends': 'Sign in to add friends.',
	'/groups': 'Sign in to start or join groups.',
	'/messages': 'Sign in to message friends and groups.',
	'/forum': 'Sign in to read and write in the forum.',
	'/workshop/mine': 'Sign in to see what you’ve published.',
	'/account/api-keys': 'Sign in to make API keys for apps, scripts and AI agents.',
	'/reports': 'Sign in to read reports.',
	'/accounts': 'Only admins can see accounts.',
	'/live-games': 'Only admins can see live games.',
	'/game-history': 'Only admins can see the game history.',
	'/server': 'Only admins can see this page.'
};

const ownNetwork = (page: Page) => {
	const address = `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`;
	return page.setExtraHTTPHeaders({ 'CF-Connecting-IP': address });
};
const email = () => `prompt-${crypto.randomUUID().slice(0, 12)}@example.com`;

test('every page that needs an account shows the same sign-in card', async ({ page }) => {
	test.slow();
	const widths = new Set<number>();
	for (const [path, reason] of Object.entries(PAGES)) {
		await page.goto(path);
		const card = page.getByTestId('sign-in');
		await expect(card.getByRole('heading', { name: TITLE }), path).toBeVisible();
		await expect(card.getByLabel('Email address'), path).toBeVisible();
		await expect(card.getByRole('button', { name: 'Next' }), path).toBeVisible();
		await expect(page.getByText('Loading…'), path).toBeHidden();
		if (reason) await expect(card.getByText(reason), path).toBeVisible();
		widths.add(Math.round((await card.boundingBox())!.width));
	}
	expect([...widths]).toHaveLength(1);
});

test('an action that needs an account asks in a sheet, then goes on with it', async ({ page }) => {
	await ownNetwork(page);
	await page.goto('/join#public');
	await page.getByRole('tabpanel', { name: 'Public' }).getByTestId('schedule-game').tap();
	const sheet = page.getByRole('dialog', { name: TITLE });
	await expect(sheet.getByLabel('Email address')).toBeVisible();
	await signInWithCode(page, email(), sheet);
	await expect(sheet).toBeHidden();
	await expect(page.getByTestId('schedule-form')).toBeVisible();
	await expect(page).toHaveURL(/\/join#public$/);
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
	await expect(page.getByRole('button', { name: 'Add a group' })).toBeEnabled();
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
