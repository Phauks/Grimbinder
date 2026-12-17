import { expect, test } from '@playwright/test';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';

test('tapping a character badge shows its ability', async ({ page }) => {
	await page.goto('/spikes/badges');
	// CSS locator: the page behind an open dialog is aria-hidden, so role queries can't see it.
	// By the player's name, so only the seat's badge matches.
	const badge = page.locator('button.badge', { hasText: /Witch.*Sam/ });
	await expect(badge).toContainText('Sam');
	await expect(badge.locator('img')).toBeVisible();
	// Measure only once the icon and fonts have loaded: a late font swap or image resizes the
	// badge, which made this check flaky under a loaded full-suite run.
	await expect
		.poll(() => badge.locator('img').evaluate((img: HTMLImageElement) => img.complete))
		.toBe(true);
	await page.evaluate(() => document.fonts.ready);
	const before = await badge.boundingBox();

	await badge.tap();
	const dialog = page.getByRole('dialog', { name: 'Witch' });
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText('Each night, choose a player');
	// The details are the app's own: no link out to another site.
	await expect(dialog.getByRole('link')).toHaveCount(0);
	expect(await badge.boundingBox()).toEqual(before);
});

test('badges are coloured by team', async ({ page }) => {
	await page.goto('/spikes/badges');
	await expect(page.getByRole('button', { name: /Witch/ })).toHaveAttribute('data-team', 'evil');
	await expect(page.getByRole('button', { name: /Saint/ })).toHaveAttribute('data-team', 'good');
	await expect(page.getByRole('button', { name: /Beggar/ })).toHaveAttribute('data-team', 'evil');
});

test("a seat's name is the badge's second half, a capsule split straight across", async ({
	page
}) => {
	// Trevor (2026-11-02): "color should split the token, like a pill", look C: the name on a
	// pale tint of the character's colour, both halves full height.
	await page.goto('/spikes/badges');
	const badge = page.getByRole('button', { name: /Witch/ });
	const name = badge.getByTestId('player-badge');
	await expect(name).toHaveText('Sam');
	await expect(name).toHaveCSS('box-shadow', 'none');
	const outer = (await badge.boundingBox())!;
	const inner = (await name.boundingBox())!;
	expect(Math.abs(inner.height - outer.height)).toBeLessThanOrEqual(1);
	expect(Math.abs(inner.x + inner.width - (outer.x + outer.width))).toBeLessThanOrEqual(1);
	const [half, pill] = await Promise.all([
		name.evaluate((el) => getComputedStyle(el).backgroundColor),
		badge.evaluate((el) => getComputedStyle(el).backgroundColor)
	]);
	expect(half).not.toBe(pill);
	expect(half).not.toBe('rgba(0, 0, 0, 0)');
});

test("a badge's icon fills the pill's rounded left end", async ({ page }) => {
	// Trevor (2026-11-02): the token "conforms to the shape of the pill".
	await page.goto('/spikes/badges');
	const badge = page.getByRole('button', { name: /Saint/ });
	const outer = (await badge.boundingBox())!;
	const icon = (await badge.locator('.icon').boundingBox())!;
	expect(Math.abs(icon.height - outer.height)).toBeLessThanOrEqual(1);
	expect(Math.abs(icon.x - outer.x)).toBeLessThanOrEqual(1);
	expect(Math.abs(icon.width - icon.height)).toBeLessThanOrEqual(1);
});

test('a Traveller badge is half good, half evil until its alignment is set', async ({ page }) => {
	await page.goto('/character-analyzer#beggar');
	const badge = page.locator('button.badge[data-character-id="beggar"]').first();
	await expect(badge).toHaveAttribute('data-team', 'traveller');
	await expect(badge).toHaveCSS('background-image', /linear-gradient/);
});

test('opening a character shows its summary and jinxes, with nothing fetched', async ({ page }) => {
	const fetched: string[] = [];
	page.on('request', (request) => {
		if (!new URL(request.url()).host.startsWith('localhost')) fetched.push(request.url());
	});
	await page.goto('/spikes/badges');
	await page.locator('button.badge', { hasText: 'Witch' }).first().tap();
	const dialog = page.getByRole('dialog', { name: 'Witch' });
	// Its reminder tokens, drawn as on the board, sit with the ability, above every section.
	const reminders = dialog.getByTestId('character-reminders');
	await expect(reminders.getByTestId('board-reminder')).toHaveText(['Cursed']);
	// The top band names the type and where the character comes from.
	await expect(dialog.locator('.character .type')).toHaveText('Minion · Sects & Violets');
	const sections = dialog.getByRole('navigation', { name: 'About this character' });
	const wide = (await dialog.boundingBox())!.width >= 40 * 16;
	await expect(sections.getByRole('button', { name: 'Summary' })).toBeVisible({ visible: wide });
	// Jinxes lists TPI's (the Witch has none).
	await sections.getByRole('button', { name: 'Jinxes' }).tap();
	await expect(dialog.getByTestId('jinx-section')).toContainText('None');
	await expect(reminders).toBeInViewport();
	expect(fetched).toEqual([]);
});

test('the Jinxes section lists every TPI jinx under the other character', async ({ page }) => {
	await page.goto('/character-analyzer#alchemist');
	await page.getByRole('button', { name: 'About the Alchemist' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Alchemist' });
	const sections = dialog.getByRole('navigation', { name: 'About this character' });
	await sections.getByRole('button', { name: 'Jinxes' }).tap();
	const jinxes = dialog.getByTestId('jinx-section');
	// Each jinx is headed by the other character's text-size badge, across the section, with
	// the jinx indented under it (Trevor, 2026-10-16).
	const bar = jinxes.locator('.entry .bar').first().locator('.badge');
	await expect(bar).toHaveAttribute('data-character-id', 'boffin');
	const barBox = (await bar.boundingBox())!;
	const sectionBox = (await jinxes.locator('.entry').first().boundingBox())!;
	expect(barBox.width).toBeGreaterThan(sectionBox.width - 2);
	await expect(jinxes.locator('.entry .body').first()).not.toHaveCSS('padding-inline-start', '0px');
});

test("a character's own badge inside its details brings them back into view", async ({ page }) => {
	// Tapping it opened a second copy over the first: a flash, and one more close (Trevor,
	// 2026-10-19). It stays tappable and highlights the details instead (Trevor, 2026-10-20).
	// Other characters' badges there still open theirs.
	await page.goto('/character-analyzer#alchemist');
	await page.getByRole('button', { name: 'About the Alchemist' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Alchemist' });
	// The jinxes name the Alchemist and the Boffin.
	await dialog
		.getByRole('navigation', { name: 'About this character' })
		.getByRole('button', { name: 'Jinxes' })
		.tap();
	const own = dialog.locator('p .badge[data-character-id="alchemist"]').first();
	await expect(own).toBeVisible();
	await expect(own).toHaveRole('button');
	await expect(own).not.toHaveAttribute('aria-haspopup');
	await expect(own).toHaveCSS('cursor', 'pointer');
	const summary = dialog.getByTestId('own-summary');
	await expect(summary).not.toHaveAttribute('data-pulse');
	await own.tap();
	await expect(summary).toHaveAttribute('data-pulse', '');
	// Drawn inside the box, so the dialog's edges can't clip it (Trevor, 2026-10-24).
	await expect(summary).toHaveCSS('box-shadow', /inset/);
	await expect(page.getByRole('dialog', { name: 'Alchemist' })).toHaveCount(1);
	await expect(dialog.locator('p .badge[data-character-id="boffin"]').first()).toHaveAttribute(
		'aria-haspopup',
		'dialog'
	);
});

test('the sections list counts the jinxes, with lines between', async ({ page }) => {
	// Trevor, 2026-10-20: a count per section, and lines between the list and the text and
	// between entries, on a computer as on a phone.
	await page.goto('/character-analyzer#alchemist');
	await page.getByRole('button', { name: 'About the Alchemist' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Alchemist' });
	const sections = dialog.getByRole('navigation', { name: 'About this character' });
	const count = (name: string) =>
		sections.getByRole('button', { name }).getByTestId('contents-count');
	// As many as the Jinxes section lists.
	const jinxes = Number(await count('Jinxes').textContent());
	expect(jinxes).toBeGreaterThan(0);
	// A line under every entry; beside the text when the list sits on its left.
	const entry = sections.getByRole('button', { name: 'Jinxes' });
	await expect(entry).not.toHaveCSS('border-bottom-width', '0px');
	const wide = (await dialog.boundingBox())!.width >= 40 * 16;
	if (wide) {
		await expect(sections).not.toHaveCSS('border-right-width', '0px');
		// The side line meets the line under the character, with no line of the list's own
		// above the first entry (Trevor, 2026-10-24).
		await expect(sections.locator('ul')).toHaveCSS('border-top-width', '0px');
		const top = (await sections.boundingBox())!.y;
		const summary = (await dialog.getByTestId('own-summary').boundingBox())!;
		expect(Math.abs(top - (summary.y + summary.height))).toBeLessThan(2);
	}

	await entry.tap();
	await expect(dialog.getByTestId('jinx-section').locator('.entry')).toHaveCount(jinxes);
});

test("a character's type and source open every character of that group", async ({ page }) => {
	// Trevor, 2026-10-20: a page of all the characters of one source script or the Carousel
	// and one character type.
	await page.goto('/character-analyzer#witch');
	await page.getByRole('button', { name: 'About the Witch' }).tap();
	const witch = page.getByRole('dialog', { name: 'Witch' });
	const line = witch.getByRole('button', { name: 'Minion · Sects & Violets' });
	await expect(line).toHaveAttribute('title', 'Every Minion from Sects & Violets');
	await line.tap();

	await expect(page.getByRole('dialog', { name: 'Sects & Violets Minions' })).toBeVisible();
	// The title follows the choices below.
	const group = page.getByRole('dialog').filter({ has: page.getByTestId('character-group') });
	// Each as every list draws a character, with its ability (Trevor, 2026-11-02).
	const entries = group.getByTestId('character-group').locator('.ring-row');
	await expect(entries).toHaveCount(4);
	await expect(entries.and(page.locator('[data-character-id="witch"]'))).toContainText(
		'if they nominate tomorrow'
	);

	// The type and source can be changed here.
	await group.getByRole('combobox', { name: 'Character type' }).tap();
	await page.getByRole('option', { name: 'Demon', exact: true }).tap();
	await expect(page.getByRole('dialog', { name: 'Sects & Violets Demons' })).toBeVisible();
	await expect(entries).toHaveCount(4);
	await group.getByRole('combobox', { name: 'Source' }).tap();
	await page.getByRole('option', { name: 'Trouble Brewing', exact: true }).tap();
	await expect(entries).toHaveAttribute('data-character-id', 'imp');

	// A character there opens its own details, over the list.
	await group.getByRole('button', { name: 'About the Imp' }).tap();
	await expect(page.getByRole('dialog', { name: 'Imp' })).toBeVisible();
});

test('a badge on its own line keeps the in-line height, with a 44px tap area', async ({ page }) => {
	// One design everywhere (Trevor, 2026-10-20): the script sheet's normal density once drew a
	// tall pill. The base button rule's 44px minimum must not stretch the badge either. A jinx's
	// pair is the sheet's badges on their own line (its characters are rings, 2026-10-28).
	const shared = [{ id: '_meta', name: 'Jinx Night' }, 'alchemist', 'marionette', 'imp'];
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	// TPI jinx: Alchemist and Marionette (wiki: Djinn's Jinxes list).
	const badge = page.locator('.jinx .badge[data-character-id="alchemist"]').first();
	await expect(badge).toBeVisible();
	const sizes = await badge.evaluate((el) => {
		const fontSize = parseFloat(getComputedStyle(el).fontSize);
		const tap = parseFloat(getComputedStyle(el, '::before').height);
		return { height: el.getBoundingClientRect().height, fontSize, tap };
	});
	expect(sizes.height).toBeLessThan(sizes.fontSize * 1.5);
	// The tap area is calc()ed from the badge height, so it can land a hair under 44px.
	expect(sizes.tap).toBeGreaterThan(43.5);
});
