import { expect, test, type Locator } from '@playwright/test';
import { glowOf } from './glow.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';
import { menuAt, openSettingsDialog } from './shell.ts';

// Trevor (2026-12-23): "We should add visual cues when something is above or below and you can't
// see it", "just do like a glowing line" (ui/more-glow.ts). A line glows along the edge of a box
// that has more past it, over the box, so nothing moves as it comes and goes.

/** Scrolls a box through its top, middle and end, checking its lines at each. */
async function followsScrolling(box: Locator) {
	const scrollTo = (share: number) =>
		box.evaluate((el, s) => (el.scrollTop = (el.scrollHeight - el.clientHeight) * s), share);
	const first = await box.evaluate((el) => el.firstElementChild!.getBoundingClientRect().width);
	await scrollTo(0);
	await expect.poll(() => glowOf(box)).toEqual({ above: false, below: true });
	await scrollTo(0.5);
	await expect.poll(() => glowOf(box)).toEqual({ above: true, below: true });
	await scrollTo(1);
	await expect.poll(() => glowOf(box)).toEqual({ above: true, below: false });
	expect(await box.evaluate((el) => el.firstElementChild!.getBoundingClientRect().width)).toBe(
		first
	);
}

test('Settings glows where there is more above or below, and takes taps through the line', async ({
	page
}) => {
	await page.goto('/scripts');
	const dialog = await openSettingsDialog(page);
	// A phone shows the list of sections, a tablet the open section beside it.
	const box = dialog.locator('.side, .content').filter({ visible: true }).last();
	await followsScrolling(box);
	const at = (await box.boundingBox())!;
	const hit = await page.evaluate(
		([x, y]) => document.elementFromPoint(x, y)?.localName,
		[at.x + at.width / 2, at.y + 1]
	);
	expect(hit).not.toBe('more-glow');
});

test("the game pane's Script glows where there is more above or below", async ({ page }) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await openPane(page, 'Script');
	await followsScrolling(page.getByTestId('pane-script'));
});

test("the sidebar's places glow, and a bar pinned to the foot hides none of them", async ({
	page
}) => {
	await page.setViewportSize({ width: 1024, height: 500 });
	await page.goto('/character-analyzer');
	// The one section with more places than a short window has room for.
	const menu = await menuAt(page, 'App');
	const places = menu.getByRole('tabpanel', { name: 'App' }).locator('.places');
	await followsScrolling(places);
	const dock = (await page.locator('.pinned-bottom').boundingBox())!;
	const box = (await places.boundingBox())!;
	expect(box.y + box.height).toBeLessThanOrEqual(dock.y + 1);
});
