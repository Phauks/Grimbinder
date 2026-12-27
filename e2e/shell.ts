import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { APP_NAME } from '../src/lib/core/brand.ts';

/**
 * The hamburger. There is no app header (2026-10-22): it heads the sidebar, sits before a
 * page's title while no sidebar shows (phones, tablets, a closed sidebar), and in a game's
 * toolbar. Only one shows at a time; the open drawer's own is "Close menu".
 */
export const menuButton = (page: Page) => page.getByRole('button', { name: 'Menu', exact: true });

/** Opens the drawer from the hamburger and returns it. */
export async function openMenu(page: Page) {
	if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await menuButton(page).tap();
	else await menuButton(page).click();
	const drawer = page.getByRole('dialog', { name: APP_NAME });
	await expect(drawer).toBeVisible();
	return drawer;
}

/** The menu: the sidebar when it shows, else the drawer, opened. */
export async function theMenu(page: Page) {
	// Once the page is up, so a sidebar still on its way isn't mistaken for none.
	await expect(menuButton(page)).toBeVisible();
	const sidebar = page.getByRole('navigation', { name: 'Menu', exact: true }).filter({
		visible: true
	});
	return (await sidebar.count()) ? sidebar : openMenu(page);
}

/** The sections on the menu's rail; each shows its places beside it (Trevor, 2026-12-23). */
export type MenuSection =
	'Play' | 'Workshop' | 'Create' | 'Social' | 'You' | 'Help' | 'App' | 'Legal' | 'Admin';

/** The menu with one section's places showing, opened first where it is a drawer. */
export async function menuAt(page: Page, section: MenuSection) {
	const drawer = page.getByRole('dialog', { name: APP_NAME });
	const menu = (await drawer.isVisible()) ? drawer : await theMenu(page);
	const tile = menu.getByRole('tab', { name: section });
	await tile.click();
	await expect(tile).toHaveAttribute('aria-selected', 'true');
	return menu;
}

/** Goes to a place in the menu, whose name may end in what waits there ("Friends 2"). */
export async function goTo(page: Page, section: MenuSection, place: string) {
	const menu = await menuAt(page, section);
	await menu.getByRole('link', { name: new RegExp(`^${place}(\\s*\\d+)?$`) }).click();
}

/** Opens Submit feedback from the menu. */
export async function openFeedback(page: Page) {
	const menu = await theMenu(page);
	await menu.getByRole('button', { name: 'Submit feedback' }).click();
}

/** Opens Settings from the menu. */
export async function openSettingsDialog(page: Page) {
	const nav = await theMenu(page);
	const settings = nav.getByRole('button', { name: 'Settings', exact: true });
	if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await settings.tap();
	else await settings.click();
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	return dialog;
}

/**
 * Every screen has a way back (Trevor, 2026-10-26): the hamburger, or a game or start-flow
 * screen's own Back. The browser's and phone's back never count: the installed iPhone app has
 * none on screen. The controls that count carry `data-way-back`; one must show, ready to tap.
 */
export async function expectWayBack(page: Page) {
	const ways = page.locator('[data-way-back]').filter({ visible: true });
	await expect(ways.first()).toBeVisible();
	await expect
		.poll(() => ways.evaluateAll((all) => all.some((el) => !el.matches(':disabled'))))
		.toBe(true);
}

/**
 * Blood on the Clocktower's ruleset version today, for a mode file a test writes "for the current
 * rules": the version goes up whenever its file changes.
 */
export const BOTC_VERSION: number = JSON.parse(
	readFileSync(new URL('../src/lib/core/data/ruleset/botc.json', import.meta.url), 'utf8')
).version;

const GAME_HEADER = ['id', 'name', 'version', 'fitsFrom', 'source', 'about', 'categories'];

/** The parts of a bundled game's file, without its header, to make a game of one's own from. */
export const partsOf = (game: Record<string, unknown>): Record<string, unknown> =>
	Object.fromEntries(Object.entries(game).filter(([key]) => !GAME_HEADER.includes(key)));

/** No news for this page, so the menu counts none, whatever another test has posted. */
export const noNews = (page: Page) =>
	page.route('**/api/news', (route) => route.fulfill({ json: { posts: [] } }));
