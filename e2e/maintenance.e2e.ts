import { expect, test, type Page } from '@playwright/test';
import { STATUS_URL } from '../src/lib/core/brand.ts';
import {
	MAINTENANCE_HEADER,
	MAINTENANCE_OVER,
	maintenanceAt,
	planFrom,
	toHeader,
	type MaintenancePlan,
	type MaintenanceRequest
} from '../src/lib/core/maintenance/maintenance.ts';
import { ADMIN_ACT_API, type SiteActRequest } from '../src/lib/core/protocol/admin/act-protocol.ts';
import { listedAdmin, signIn } from './admin.ts';
import { addGameFiles } from './game-files.ts';
import { createGame, pickOption } from './new-game.ts';
import { expectWayBack, goTo } from './shell.ts';
import { hostRoom } from './table-rooms.ts';
import { openTab } from './tabs.ts';

// Maintenance mode (Trevor, 2026-12-24: "Add functionality to allow maintenance mode for the
// website"; he picked a message over the whole screen). Every test shares one server, so none may
// really close it: the page's own answers are given the header the Worker adds, and
// worker/maintenance.test.ts checks the Worker.

const asked: MaintenanceRequest = {
	startsIn: 0,
	takes: 45,
	games: 'finish',
	message: "We're moving saved games to a faster server."
};
const planned = (change: Partial<MaintenanceRequest> = {}) =>
	planFrom({ ...asked, ...change }, undefined, Date.now());

/** The server as this page finds it, closed or soon to be as `plan` says, until told otherwise. */
async function closeSite(page: Page, plan?: MaintenancePlan) {
	const site = { plan };
	await page.route('**/api/**', async (route) => {
		const { pathname } = new URL(route.request().url());
		if (!site.plan) return route.fallback();
		const now = maintenanceAt(site.plan, Date.now());
		const headers = { [MAINTENANCE_HEADER]: toHeader(now), 'Cache-Control': 'no-store' };
		if (now.startsIn === 0 && !/^\/api\/(auth|admin|health|room\/)/.test(pathname))
			return route.fulfill({ status: 503, headers, json: { error: 'Closed' } });
		const response = await route.fetch();
		await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
	});
	return site;
}

const screen = (page: Page) => page.getByTestId('maintenance');
const card = (page: Page) => page.getByTestId('maintenance-card');

test('a closed site says so over the whole app, which still opens offline', async ({ page }) => {
	const site = await closeSite(page, planned());
	await page.goto('/library');
	await expect(screen(page)).toBeVisible();
	await expect(page.getByRole('heading', { name: "We're down for maintenance" })).toBeVisible();
	// It names the day when that is tomorrow, as late in the evening.
	await expect(screen(page)).toContainText(/We expect to be back around (\w+ )?\d+:\d\d/);
	await expect(screen(page)).toContainText('faster server');
	await expect(page.getByRole('link', { name: 'Status page' })).toHaveAttribute('href', STATUS_URL);
	const again = page.getByRole('button', { name: 'Try again' });
	await again.tap();
	await expect(screen(page).getByRole('status')).toHaveText('Still down for maintenance');

	await page.getByRole('button', { name: 'Continue offline' }).tap();
	await expect(screen(page)).toBeHidden();
	await expectWayBack(page);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Library', level: 1 })).toBeVisible();
	await expect(screen(page)).toBeHidden();

	// Open again: the next visit is as ever, without anyone being asked.
	site.plan = planned({ message: 'Another time' });
	await page.goto('/');
	await expect(screen(page)).toContainText('Another time');
	site.plan = undefined;
	await again.tap();
	await expect(screen(page)).toBeHidden();
});

test('an admin can sign in while the site is closed', async ({ page }) => {
	await closeSite(page, planned());
	await page.goto('/');
	await screen(page).getByRole('button', { name: 'Admin sign-in' }).tap();
	await expect(screen(page)).toBeHidden();
	await expect(page).toHaveURL(/\/sign-in#\/$/);
	await expect(page.getByText('Only admins can use the whole site')).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Email' })).toBeEnabled();
});

test('a game on this device is never covered', async ({ page }) => {
	await addGameFiles(page, 'out-of-place');
	await createGame(page, 'Out of Place', /\/place-games\/wildheart-out-of-place$/);
	await closeSite(page, planned());
	const told = page.waitForResponse('**/api/auth/session');
	await page.reload();
	expect((await told).headers()).toHaveProperty(MAINTENANCE_HEADER.toLowerCase());
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
	await expect(screen(page)).toBeHidden();
	await expect(card(page)).toBeHidden();
});

test('people hear of it before it starts, and in an online game too', async ({ page }) => {
	await addGameFiles(page, 'out-of-place');
	const site = await closeSite(page, planned({ startsIn: 15 }));
	await page.goto('/');
	await expect(card(page)).toContainText(/Maintenance starts at (\w+ )?\d+:\d\d/);
	await card(page).getByRole('button', { name: 'OK' }).tap();
	await expect(card(page)).toBeHidden();
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
	await expect(card(page)).toBeHidden();

	await hostRoom(page, 'Out of Place', 'place-games/wildheart-out-of-place');
	await expect(card(page)).toContainText('You can finish this game.');
	await card(page).getByRole('button', { name: 'OK' }).tap();
	// It has begun: the game goes on.
	site.plan = planned();
	await page.evaluate(() => fetch('/api/health'));
	await page.reload();
	await expect(card(page)).toContainText("We're down for maintenance");
	await expect(screen(page)).toBeHidden();
});

test('an admin turns it on, changes it and turns it off', async ({ page }, testInfo) => {
	await signIn(page, listedAdmin(testInfo, 19));
	const site = await closeSite(page);
	const sent: SiteActRequest[] = [];
	await page.route(`**${ADMIN_ACT_API}`, async (route) => {
		const request = route.request().postDataJSON() as SiteActRequest;
		sent.push(request);
		site.plan = request.maintenance && planFrom(request.maintenance, site.plan, Date.now());
		const header = site.plan ? toHeader(maintenanceAt(site.plan, Date.now())) : MAINTENANCE_OVER;
		await route.fulfill({
			headers: { [MAINTENANCE_HEADER]: header, 'Cache-Control': 'no-store' },
			json: { emailed: true }
		});
	});
	await goTo(page, 'Admin', 'Server');
	await openTab(page, 'Maintenance');
	const panel = page.getByTestId('maintenance-panel');
	await expect(page.getByRole('heading', { name: 'Maintenance is off' })).toBeVisible();
	await pickOption(page, panel.getByRole('combobox', { name: 'Starts' }), 'Now');
	await pickOption(page, panel.getByRole('combobox', { name: 'Should take' }), '1 hour');
	await panel.getByRole('textbox', { name: 'Message (optional)' }).fill('Moving house');
	await panel.getByRole('button', { name: 'Turn on maintenance' }).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Turn on maintenance?' });
	await expect(confirm).toContainText('Online games already going can finish.');
	await confirm.getByRole('button', { name: 'Confirm' }).tap();

	// On, and an admin still uses the site.
	await expect(page.getByRole('heading', { name: 'Maintenance is on' })).toBeVisible();
	await expect(screen(page)).toBeHidden();
	expect(sent[0]).toEqual({
		action: 'maintenance-on',
		maintenance: { startsIn: 0, takes: 60, games: 'finish', message: 'Moving house' }
	});
	await pickOption(
		page,
		panel.getByRole('combobox', { name: 'Online games already going' }),
		'Pause them'
	);
	await panel.getByRole('button', { name: 'Save changes' }).tap();
	await expect(page.getByText('Changes saved')).toBeVisible();
	expect(sent[1]).toMatchObject({
		action: 'maintenance-change',
		maintenance: { takes: 'keep', games: 'pause', message: 'Moving house' }
	});

	await panel.getByRole('button', { name: 'Turn off maintenance' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Turn off maintenance?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('heading', { name: 'Maintenance is off' })).toBeVisible();
	expect(sent[2]).toEqual({ action: 'maintenance-off' });
});
