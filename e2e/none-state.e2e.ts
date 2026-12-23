import { expect, test } from '@playwright/test';
import { pickScript } from './new-game.ts';
import { openStep } from './bag-steps.ts';
import { firstNight } from './first-night.ts';
import { openPane } from './players.ts';

// Trevor, 2026-11-19: "Character specific none is bad. We should unify all empty null ones
// into single format, as decided by previous None for announcements". Every empty state is
// NoneState: an icon and what is missing, inset to where a row's text starts (2026-12-23).

test('an empty Fabled section shows the shared None, not a dashed slot', async ({ page }) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await openStep(page, 'Characters');
	const fabled = page.getByRole('button', { name: 'Fabled', exact: true });
	await fabled.tap();
	await expect(fabled).toHaveAttribute('aria-expanded', 'true');
	const section = page.locator(`[id="${await fabled.getAttribute('aria-controls')}"]`);
	const none = section.locator('.none-state');
	await expect(none).toHaveText('No characters');
	await expect(none.locator('svg')).toBeVisible();
	const look = await none.evaluate((el) => {
		const s = getComputedStyle(el);
		return {
			italic: s.fontStyle,
			align: s.textAlign,
			border: s.borderTopStyle,
			inset: parseFloat(s.paddingInlineStart),
			height: el.getBoundingClientRect().height
		};
	});
	expect(look.italic).toBe('normal');
	expect(['start', 'left']).toContain(look.align);
	expect(look.border).toBe('none');
	expect(look.inset).toBeGreaterThan(0);
	// A row tall, so a tap target's room is kept for what may appear there.
	expect(look.height).toBeGreaterThanOrEqual(44);
});

// Trevor, 2026-12-23, picked "A: Big icon in the middle": an empty screen shows its own icon,
// large and faint, over words that say what is missing.
test('a view with nothing in it says so in the middle of its room', async ({ page }) => {
	await firstNight(page);
	const votes = (await openPane(page, 'Votes')).getByTestId('pane-votes');
	const none = votes.locator('.none-state');
	await expect(none).toHaveText('No votes');
	const [room, icon] = await Promise.all(
		[votes, none.locator('svg')].map(async (part) => (await part.boundingBox())!)
	);
	const middle = (from: number, size: number) => from + size / 2;
	expect(icon.height).toBeGreaterThan(48);
	expect(Math.abs(middle(icon.x, icon.width) - middle(room.x, room.width))).toBeLessThan(16);
	// The words are under it, so the icon itself sits a little above the middle.
	const above = middle(room.y, room.height) - middle(icon.y, icon.height);
	expect(above).toBeGreaterThan(0);
	expect(above).toBeLessThan(48);
	// It fits its room, so an empty view never scrolls.
	expect(await votes.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
});
