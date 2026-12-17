import { expectInRoom } from './player-status.ts';
import { notesToggle, openNotes, tabNames } from './tabs.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	addNote,
	expectNotes,
	leaveNote,
	newNoteRow,
	noteRows,
	noteText,
	noteTitle,
	rewriteNote
} from './notes.ts';
import { openCogSettings, openPlayerSettings, openProfile, setPlayerName } from './player-name.ts';
import { expectMatchingIconRow } from './icon-row.ts';
import { expectTitleBesideOrUnder } from './title-row.ts';
import { toBoard } from './new-game.ts';
import { APP_NAME } from '../src/lib/core/app-name.ts';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';

/** The words in a rich text box, a line break as "\n" (notes share the cards' box, 2026-10-31). */
const lines = (box: Locator) => () => box.evaluate((el) => (el as HTMLElement).innerText.trimEnd());

// Player view (09-player-script-view.md): a reading page with the script, night order and notes.

/**
 * Notes save a moment after typing (a debounce, then IndexedDB). A test waits for what is
 * actually stored before it reloads, never a fixed time, which a busy machine can outrun.
 */
async function storedNotes(page: Page): Promise<{ title: string; hidden: boolean }[]> {
	return page.evaluate(
		() =>
			new Promise((resolve, reject) => {
				const req = indexedDB.open('grim-games-player');
				req.onerror = () => reject(req.error);
				req.onsuccess = () => {
					const db = req.result;
					if (!db.objectStoreNames.contains('notebooks')) {
						db.close();
						resolve([]);
						return;
					}
					const all = db.transaction('notebooks').objectStore('notebooks').getAll();
					all.onsuccess = () => {
						db.close();
						resolve(
							(all.result as { notes: { title: string; hidden: boolean }[] }[]).flatMap((b) =>
								b.notes.map(({ title, hidden }) => ({ title, hidden }))
							)
						);
					};
				};
			})
	);
}

/** Opens Settings from the menu: Player view has no app header, as the board has none. */
async function openSettings(page: Page) {
	await page.getByRole('button', { name: 'Menu', exact: true }).tap();
	await page
		.getByRole('dialog', { name: APP_NAME })
		.getByRole('button', { name: 'Settings' })
		.tap();
}

test.beforeEach(async ({ page }) => {
	await page.goto('/play');
	// No script yet: the base three are offered here, since /scripts no longer lists them.
	// The first load fetches the character data, slow on a busy machine.
	await expect(page.getByRole('button', { name: 'Custom' })).toBeVisible({ timeout: 15_000 });
	await page.getByRole('button', { name: 'Trouble Brewing' }).tap();
	await expect(page.getByRole('heading', { name: 'Trouble Brewing', level: 1 })).toBeVisible();
});

test('the player view is a reading page, with no Storyteller controls', async ({ page }) => {
	// Script, night order, the town and notes only (Trevor, 2026-10-16: "nothing close to ...
	// controls"; 2026-10-19: a Grim tab of what the town knows). The live room is a row over
	// the tabs, not a tab (plan J12).
	const onRow = await page.getByRole('tab').allTextContents();
	const more = page.getByRole('button', { name: 'More tabs' });
	if (await more.count()) {
		await more.tap();
		const menu = page.getByRole('dialog', { name: 'More tabs' });
		onRow.push(
			...(await menu.getByRole('button', { name: /^(?!Close$)/ }).allTextContents()).map((name) =>
				name.trim()
			)
		);
		await page.keyboard.press('Escape');
	}
	// Where Notes show beside the chosen tab (plan E3), their button ends the bar.
	if (await notesToggle(page).count()) onRow.push('Notes');
	expect(onRow).toEqual(['Script', 'Night', 'Grim', 'Notes']);
	await expect(page.getByTestId('seat-ring')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /seat/i })).toHaveCount(0);
});

test('the settings cog opens Theme, the board looks, and Theme opens the one Settings', async ({
	page
}) => {
	// Plan E2 (Trevor, 2026-10-26: "easier access to accessibility, zoom, font size for
	// players"); the board's looks left Settings for a Theme panel beside the board (Trevor,
	// 2026-11-18), which the cog opens; its own cog opens the one Settings.
	const cog = page.getByTestId('you-button');
	await expect(cog).toHaveAccessibleName('Settings');
	await cog.tap();
	const theme = page.getByRole('dialog', { name: 'Theme', exact: true });
	const bands = theme.getByTestId('theme-panel').getByRole('button', { expanded: false });
	await expect(bands).toHaveCount(7);
	// One band open at a time.
	await theme.getByRole('button', { name: 'Character tokens' }).tap();
	await expect(theme.getByRole('slider', { name: 'Character token size' })).toBeVisible();
	await theme.getByRole('button', { name: 'Reminder tokens' }).tap();
	await expect(theme.getByRole('slider', { name: 'Character token size' })).toHaveCount(0);
	await expect(theme.getByRole('slider', { name: 'Reminder token size' })).toBeVisible();
	await theme.getByTestId('theme-sheet-settings').tap();
	await expect(theme).toBeHidden();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	const sections = settings.getByRole('navigation', { name: 'Settings sections' });
	await expect(sections).toBeVisible();
	// Nine sections: Board and Tokens are in Theme now.
	await expect(sections.getByRole('button', { name: 'Board', exact: true })).toHaveCount(0);
	await expect(sections.getByRole('button', { name: 'Tokens', exact: true })).toHaveCount(0);
	await sections.getByRole('button', { name: 'Text', exact: true }).tap();
	const size = settings.getByRole('slider', { name: 'Text size', exact: true });
	await size.fill('1.25');
	await expect(size).toHaveAttribute('aria-valuetext', '125%');
	expect(
		await page.evaluate(() =>
			getComputedStyle(document.documentElement).getPropertyValue('--text-scale')
		)
	).toBe('1.25');
	// Pinch to zoom zooms every screen, so it is in Text.
	await expect(
		settings.getByRole('checkbox', { name: 'Pinch to zoom', includeHidden: true })
	).toHaveCount(1);
	// Not in a room: Settings > Player has no name to set yet.
	const back = settings.getByRole('button', { name: 'All settings' });
	if (await back.isVisible()) await back.tap();
	await sections.getByRole('button', { name: 'Player', exact: true }).tap();
	await expect(settings.getByRole('button', { name: 'Edit your name' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
});

test("the script's name never breaks inside a word, beside its logo and buttons", async ({
	page
}) => {
	// It broke as "Troub / le Brewi / ng" on a phone (2026-10-23); it shrinks to fit instead.
	const title = page.getByRole('heading', { name: 'Trouble Brewing', level: 1 });
	const broken = await title.evaluate((el) => {
		const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		let text: Node | null;
		while ((text = walk.nextNode()) && !text.textContent?.includes('Trouble'));
		const words = [...(text?.textContent ?? '').matchAll(/\S+/g)];
		return words.filter((word) => {
			const range = document.createRange();
			range.setStart(text!, word.index);
			range.setEnd(text!, word.index + word[0].length);
			const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
			return tops.size > 1;
		}).length;
	});
	expect(broken).toBe(0);
	// Nothing pushes the page sideways.
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
		await page.evaluate(() => document.documentElement.clientWidth)
	);
});

test('tabs that do not fit move into a ⋯ menu instead of wrapping', async ({ page }) => {
	// Trevor, 2026-10-20: on his Pixel the tabs wrapped onto a second line; "triple dot drop
	// down". A narrow screen stands in for a big text size.
	await page.setViewportSize({ width: 260, height: 640 });
	const tabs = page.getByRole('tablist');
	const more = page.getByRole('button', { name: 'More tabs' });
	await expect(more).toBeVisible();
	const tops = await page
		.getByRole('tab')
		.evaluateAll((els) => [
			...new Set(els.map((el) => Math.round(el.getBoundingClientRect().top)))
		]);
	expect(tops).toHaveLength(1);
	expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

	// Picking one from the menu opens it and keeps it on the row.
	await more.tap();
	await page
		.getByRole('dialog', { name: 'More tabs' })
		.getByRole('button', { name: 'Notes' })
		.tap();
	await expect(page.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('tabpanel', { name: 'Notes' })).toBeVisible();

	// With room again, every tab is back on the row and the ⋯ button goes.
	await page.setViewportSize({ width: 1000, height: 640 });
	await expect.poll(() => tabNames(page)).toEqual(['Script', 'Night', 'Grim', 'Notes']);
	await expect(more).toHaveCount(0);
});

test('the tabs sit in a bar along the bottom, the chosen one filled', async ({ page }) => {
	// Trevor, 2026-10-31: a bottom bar with an icon over each tab, the chosen icon filled,
	// gold and a little larger, with no line or pill.
	const bar = page.getByRole('tablist');
	const atBottom = async () => {
		const box = (await bar.boundingBox())!;
		const screen = page.viewportSize()!;
		// The bar's own bottom padding (clear of a gesture bar) is part of the strip.
		const strip = (await bar.evaluate((el) => el.parentElement!.getBoundingClientRect().bottom))!;
		expect(box.y).toBeGreaterThan(screen.height / 2);
		expect(Math.abs(strip - screen.height)).toBeLessThanOrEqual(1);
	};
	// A short tab still has its bar at the foot of the screen, with nothing to scroll.
	await openNotes(page);
	await atBottom();
	expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
		true
	);
	// A long one keeps it there while the page scrolls under it.
	await page.getByRole('tab', { name: 'Script' }).tap();
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
	await atBottom();
	// And at the end of the page, where it meets the screen's edge just the same.
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await atBottom();
	// Every tab has its icon; only the chosen one's is drawn larger.
	const widths = await page
		.getByRole('tab')
		.evaluateAll((tabs) =>
			tabs.map((tab) =>
				(tab.querySelector('[data-icon]')?.getBoundingClientRect().width ?? 0).toFixed(0)
			)
		);
	expect(await tabNames(page)).toEqual(['Script', 'Night', 'Grim', 'Notes']);
	expect(Number(widths[0])).toBeGreaterThan(Number(widths[1]));
	expect(new Set(widths.slice(1)).size).toBe(1);
	// Notes showing beside the tab (plan E3): their button is drawn as the chosen tab's.
	const toggle = notesToggle(page);
	if (await toggle.count()) {
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		const width = await toggle.evaluate((el) =>
			(el.querySelector('[data-icon]')?.getBoundingClientRect().width ?? 0).toFixed(0)
		);
		expect(width).toBe(widths[0]);
	}
});

test('Notes show beside the chosen tab where there is room, and as a tab on a phone', async ({
	page
}) => {
	// Plan E3 (Trevor, 2026-11-12, option A of the mockups in /mnt/project-files/notes-beside/):
	// the Notes button opens them on the right on a wide screen and under the tab on an upright
	// tablet; a phone has room for neither, so there Notes stay a tab of their own.
	const toggle = notesToggle(page);
	const bar = page.locator('[data-bottom-bar]');
	if (test.info().project.name === 'phone') {
		await expect(toggle).toHaveCount(0);
		await expect(page.getByRole('tab', { name: 'Notes' })).toBeVisible();
		return;
	}
	// Off at first: the chosen tab alone, and the Notes button not filled.
	await expect(page.getByRole('tab', { name: 'Notes' })).toHaveCount(0);
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	const notes = page.getByRole('complementary', { name: 'Notes' });
	await expect(notes).toHaveCount(0);

	// Under the Script tab on an upright tablet, which stays chosen.
	await toggle.tap();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('tab', { name: 'Script' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('button', { name: 'Townsfolk', exact: true })).toBeVisible();
	await addNote(page, notes, { title: 'Day 1', text: 'Seat 3 claims Chef' });
	const panel = page.getByRole('tabpanel', { name: 'Script' });
	const under = async () => {
		// The tab scrolls in its own box above them.
		const above = await panel.evaluate((el) => el.parentElement!.getBoundingClientRect().bottom);
		const box = (await notes.boundingBox())!;
		expect(box.y).toBeGreaterThanOrEqual(above - 1);
		// It ends above the bar: nothing of it goes under (Trevor, 2026-11-06: "stuff being
		// covered up"), and the screen itself does not scroll.
		expect(box.y + box.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
		expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
			true
		);
	};
	await under();

	// Beside the Grim too, the same notes, still written in.
	await page.getByRole('tab', { name: 'Grim' }).tap();
	await expect(page.getByTestId('grim-seat').first()).toBeVisible();
	await expectNotes(notes, ['Day 1: Seat 3 claims Chef']);

	// On a wide screen they move to the right of the tab, and end above the bar there too.
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect
		.poll(async () => (await notes.boundingBox())!.x)
		.toBeGreaterThan((await page.getByRole('tabpanel', { name: 'Grim' }).boundingBox())!.x + 400);
	await page.getByRole('tab', { name: 'Script' }).tap();
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const box = (await notes.boundingBox())!;
	expect(box.y).toBeGreaterThanOrEqual(-1);
	expect(box.y + box.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
	// Down to the bar, with the tab scrolling in its own column and the screen not at all, so
	// there is one scroll bar for each (Trevor, 2026-11-18: "notes don't go all the way down
	// and it appears we have two scrollbars").
	expect(box.y + box.height).toBeGreaterThanOrEqual((await bar.boundingBox())!.y - 1);
	expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
		true
	);
	// Out to the screen's right edge, so their scroll bar runs down the edge, not boxed inside
	// the page (Trevor, 2026-12-16: "constrained right scrollbar area").
	expect(
		await notes.evaluate((el) =>
			Math.abs(el.getBoundingClientRect().right - document.documentElement.clientWidth)
		)
	).toBeLessThan(1);
	await expectNotes(notes, ['Day 1: Seat 3 claims Chef']);

	// Off again, and remembered: a reload keeps the choice.
	await toggle.tap();
	await expect(notes).toHaveCount(0);
	await page.reload();
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.tap();
	await page.reload();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expectNotes(notes, ['Day 1: Seat 3 claims Chef']);
});

test("the player view's menu is the app's, and leaving it asks first", async ({ page }) => {
	// The app pages' hamburger, as no sidebar shows on a phone or tablet (Trevor, 2026-10-24).
	const menu = page.getByRole('button', { name: 'Menu', exact: true });
	const title = page.getByRole('heading', { name: 'Trouble Brewing', level: 1 });
	const [m, h] = [(await menu.boundingBox())!, (await title.boundingBox())!];
	// Level with the header's buttons; the title under them on a phone, beside them on a
	// tablet (Trevor, 2026-10-26 and 2026-10-31).
	const cog = (await page.getByTestId('you-button').boundingBox())!;
	expect(Math.abs(m.y - cog.y)).toBeLessThan(m.height / 2);
	await expectTitleBesideOrUnder(page.locator('header'), h, cog);
	// Never under the hamburger.
	if (h.y < m.y + m.height) expect(h.x).toBeGreaterThanOrEqual(m.x + m.width);

	await menu.tap();
	const drawer = page.getByRole('dialog', { name: APP_NAME });
	await drawer.getByRole('link', { name: 'Library', exact: true }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Leave the script?' });
	await expect(ask).toBeVisible();
	await expect(ask).toContainText('Your notes, scratch pads and guesses stay on this device.');
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page).toHaveURL(/\/play$/);

	// Join game is still the player view, so it doesn't ask.
	await menu.tap();
	await drawer.getByRole('link', { name: 'Join game' }).tap();
	await expect(page).toHaveURL(/\/join$/);
	await expect(ask).toHaveCount(0);

	// Join game shows none of the phone's script (plan J1), so leaving it has nothing to ask.
	await expect(page.getByRole('heading', { name: 'Join game', level: 1 })).toBeVisible();
	await menu.tap();
	await drawer.getByRole('link', { name: 'Library', exact: true }).tap();
	await expect(page).toHaveURL(/\/library$/);
	await expect(ask).toHaveCount(0);

	// From the script itself it asks, and Confirm leaves.
	await page.goto('/play');
	await menu.tap();
	await drawer.getByRole('link', { name: 'Library', exact: true }).tap();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/library$/);
});

test('a notebook saved in an older format starts fresh', async ({ page }) => {
	// Stored data is never migrated (Trevor, 2026-11-10): a v4 notebook from when /play had a
	// seat circle reads as none (notebook.ts readNotebook). The notebook's database opens with
	// the Notes tab, so open it once first.
	await openNotes(page);
	// A new notebook starts with no notes, only "+ New note" (Trevor, 2026-10-29).
	await expect(page.locator('[data-note]')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'New note' })).toBeVisible();
	await page.evaluate(
		() =>
			new Promise<void>((resolve, reject) => {
				const open = indexedDB.open('grim-games-player', 1);
				open.onsuccess = () => {
					const tx = open.result.transaction('notebooks', 'readwrite');
					tx.objectStore('notebooks').put({
						schemaVersion: 4,
						scriptKey: 'edition:tb',
						notes: [{ noteId: 'n1', title: 'Mine', text: 'Chef 0' }],
						seats: [
							{ seatId: 's1', name: '', note: '' },
							{ seatId: 's2', name: 'Sam', note: 'Claimed Chef' }
						],
						updatedAt: 1
					});
					tx.oncomplete = () => {
						open.result.close();
						resolve();
					};
					tx.onerror = () => reject(tx.error);
				};
				open.onerror = () => reject(open.error);
			})
	);
	await page.reload();
	await openNotes(page);
	await expect(page.getByRole('button', { name: 'New note' })).toBeVisible();
	await expect(page.locator('[data-note]')).toHaveCount(0);
});

test('the script tab lists characters by type with their abilities', async ({ page }) => {
	await expect(page.getByRole('heading', { name: 'Townsfolk' })).toBeVisible();
	// 22 on the character sheet plus its 5 recommended Travellers (wiki: Trouble Brewing).
	await expect(page.locator('[data-character]')).toHaveCount(27);
	// Outside a game the Travellers are the recommended ones, each marked so (Trevor, 2026-11-02).
	await expect(page.getByRole('heading', { name: 'Travellers', exact: true })).toBeVisible();
	await expect(page.locator('[data-character="scapegoat"]')).toContainText('Recommended');
	const empath = page.locator('[data-character="empath"]');
	await expect(empath).toContainText('Each night, you learn how many of your 2 alive neighbors');
	await empath.getByRole('button', { name: /Empath/ }).tap();
	await expect(page.getByRole('dialog', { name: 'Empath' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open wiki' })).toHaveAttribute(
		'href',
		/wiki\.bloodontheclocktower\.com\/Empath/
	);
	await page.keyboard.press('Escape');
	// Wait for the dialog to go: its wiki section list has a Jinxes button too.
	await expect(page.getByRole('dialog', { name: 'Empath' })).toBeHidden();
	// No jinxes on the script, no Jinxes section, as with Fabled and Loric (Trevor, 2026-11-03).
	const panel = page.getByRole('tabpanel', { name: 'Script' });
	await expect(panel.getByRole('button', { name: 'Jinxes' })).toHaveCount(0);

	// Sections close from their header and stay closed after a reload (Trevor, 2026-10-16).
	// No "* Not the first night" footnote (Trevor, 2026-10-18).
	await expect(page.getByText('Not the first night')).toHaveCount(0);
	await panel.getByRole('button', { name: 'Townsfolk', exact: true }).tap();
	await expect(empath).toBeHidden();
	await page.reload();
	await expect(
		page
			.getByRole('tabpanel', { name: 'Script' })
			.getByRole('button', { name: 'Townsfolk', exact: true })
	).toHaveAttribute('aria-expanded', 'false');
	await expect(empath).toBeHidden();
	await page.getByRole('button', { name: 'Townsfolk', exact: true }).tap();
	await expect(empath).toBeVisible();

	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

test('tapping a player count highlights its column, and it is remembered', async ({ page }) => {
	const panel = page.getByRole('tabpanel', { name: 'Script' });
	const seven = panel.getByRole('button', { name: '7 players' });
	await expect(seven).toHaveAttribute('aria-pressed', 'false');
	await seven.tap();
	await expect(seven).toHaveAttribute('aria-pressed', 'true');
	// 7 players: 5 Townsfolk, 0 Outsiders, 1 Minion, 1 Demon (wiki: Setup).
	await expect(panel.locator('td[data-current]')).toHaveText(['5', '0', '1', '1']);
	// The chosen total is gold, its counts below red, and lines part the counts (Trevor,
	// 2026-10-18).
	const look = await panel
		.locator('td[data-current]')
		.first()
		.evaluate((td) => {
			const colour = (value: string) => {
				const probe = document.createElement('div');
				probe.style.color = value;
				td.append(probe);
				const c = getComputedStyle(probe).color;
				probe.remove();
				return c;
			};
			const total = td.closest('table')!.querySelector('thead th[data-current]')!;
			return {
				gold: colour('var(--heading)'),
				red: colour('var(--accent)'),
				total: getComputedStyle(total).backgroundColor,
				count: getComputedStyle(td).backgroundColor,
				column: getComputedStyle(td).borderInlineStartStyle,
				counts: getComputedStyle(total).borderBottomStyle
			};
		});
	expect(look.total).toBe(look.gold);
	expect(look.count).toBe(look.red);
	expect([look.column, look.counts]).toEqual(['solid', 'solid']);
	await page.reload();
	await expect(seven).toHaveAttribute('aria-pressed', 'true');
	await seven.tap();
	await expect(seven).toHaveAttribute('aria-pressed', 'false');
	await expect(panel.locator('td[data-current]')).toHaveCount(0);
	// Anywhere in a column picks it, not just its number (Trevor, 2026-10-17).
	await panel.locator('tbody tr[data-type="minion"] td').nth(2).tap();
	await expect(seven).toHaveAttribute('aria-pressed', 'true');
});

test('First night and Other nights each close from their header, remembered', async ({ page }) => {
	// Trevor, 2026-10-19: both nights collapsible.
	await page.getByRole('tab', { name: 'Night', exact: true }).tap();
	const first = page.getByRole('button', { name: 'First night' });
	const other = page.getByRole('button', { name: 'Other nights' });
	await expect(first).toHaveAttribute('aria-expanded', 'true');
	await expect(other).toHaveAttribute('aria-expanded', 'true');
	// A closed section shows how many it holds (Trevor, 2026-10-19): here, who wakes.
	const waking = await page.locator('section[data-night="first"] li:has([data-type])').count();
	expect(waking).toBeGreaterThan(0);
	await expect(first.getByTestId('section-count')).toHaveCount(0);
	await first.tap();
	await expect(first).toHaveAttribute('aria-expanded', 'false');
	await expect(first.getByTestId('section-count')).toHaveText(String(waking));
	await expect(page.locator('section[data-night="first"] li[data-step="poisoner"]')).toBeHidden();
	await expect(page.locator('section[data-night="other"] li[data-step="poisoner"]')).toBeVisible();
	await page.reload();
	await page.getByRole('tab', { name: 'Night', exact: true }).tap();
	await expect(first).toHaveAttribute('aria-expanded', 'false');
	await expect(other).toHaveAttribute('aria-expanded', 'true');
});

test('each heading stays pinned at the top while its section scrolls, then hands over', async ({
	page
}) => {
	// Trevor, 2026-10-31: "pin first night and other night while scrolling", "probably just for
	// everything": every caret section's header (Collapsible) pins within its own section.
	await page.getByRole('tab', { name: 'Night', exact: true }).tap();
	const first = page.getByRole('button', { name: 'First night' });
	const other = page.getByRole('button', { name: 'Other nights' });
	const top = (l: typeof first) => l.evaluate((el) => el.getBoundingClientRect().top);
	const otherAt = await other.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
	const headOf = (l: typeof first) => l.locator('xpath=ancestor::div[contains(@class,"head")][1]');
	// Halfway down the first night: its header (the band and the room round it) is at the top,
	// over the rows.
	await page.evaluate((y) => window.scrollTo(0, y / 2), otherAt);
	await expect.poll(() => top(headOf(first))).toBeLessThan(2);
	const head = await first.boundingBox();
	const hidden = await page.evaluate(
		({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.textContent?.trim(),
		{ x: head!.x + head!.width / 2, y: head!.y + head!.height / 2 }
	);
	expect(hidden).toContain('First night');
	// Filled only while stuck over rows; at rest the header shows the box it sits in.
	await expect(headOf(first)).toHaveAttribute('data-stuck');
	await expect(headOf(other)).not.toHaveAttribute('data-stuck');
	// At the end, First night has been pushed up by Other nights, never over it.
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect
		.poll(async () => (await first.boundingBox())!.y + (await first.boundingBox())!.height)
		.toBeLessThanOrEqual((await other.boundingBox())!.y + 1);
	expect(await top(other)).toBeGreaterThanOrEqual(0);
});

test("the night order shows who wakes, with TPI's night text", async ({ page }) => {
	await page.getByRole('tab', { name: 'Night', exact: true }).tap();
	const first = page.locator('section[data-night="first"]');
	// Every step is the character row, Dusk, Dawn and the info steps with their own picture
	// in the ring (Trevor, 2026-11-05); Minion info and Demon info are a red M and D (Trevor,
	// 2026-10-28).
	const minionInfo = first.locator('li[data-step="minioninfo"]');
	await expect(minionInfo.locator('.band')).toContainText('Minion info');
	await expect(minionInfo.locator('.ring .token[data-marker="minioninfo"] text')).toHaveText('M');
	await expect(first.locator('.ring .token[data-marker="demoninfo"] text')).toHaveText('D');
	// Each says what happens there, where a character's ability goes (Trevor, 2026-10-28;
	// 2026-11-05).
	await expect(minionInfo.locator('.ring-ability')).toContainText('Wake the Minions');
	await expect(first.locator('li[data-step="demoninfo"] .ring-ability')).toContainText(
		'Wake the Demon'
	);
	// No numbers (Trevor, 2026-11-05: "just don't include numbers"), and Dawn is last.
	await expect(first.locator('.num')).toHaveCount(0);
	await expect(first.locator('li').last()).toHaveAttribute('data-step', 'dawn');
	const poisoner = first.locator('li[data-step="poisoner"]');
	await expect(poisoner.locator('.band')).toContainText('Poisoner');
	// A line runs between steps (Trevor, 2026-10-19).
	expect(await poisoner.evaluate((li) => getComputedStyle(li).borderTopStyle)).toBe('solid');
	// The ring shows the character's page.
	await poisoner.getByRole('button', { name: 'About the Poisoner' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Poisoner' });
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	// TPI's text, with its :reminder: drawn as the Poisoner's token.
	await expect(poisoner).toContainText('chooses a player');
	await expect(poisoner).not.toContainText(':reminder:');
	const other = page.locator('section[data-night="other"]');
	await expect(other.locator('li[data-step="imp"]')).toContainText('chooses a player');
});

test('titled notes are kept after a reload, and deleting asks first', async ({ page }) => {
	await openNotes(page);
	// A new note left with nothing in it is not kept.
	await page.getByRole('button', { name: 'New note' }).tap();
	const fresh = newNoteRow(page);
	// Tapping "+ New note" focuses nothing, so the phone keyboard stays closed (Trevor).
	await expect(noteTitle(fresh)).toBeVisible();
	await expect(noteTitle(fresh)).not.toBeFocused();
	await expect(noteText(fresh)).not.toBeFocused();
	await noteTitle(fresh).tap();
	await leaveNote(page);
	await expect(fresh).toHaveCount(0);
	await expect(noteRows(page)).toHaveCount(0);
	// Written where it sits (Trevor, 2026-11-02), and kept as it is left.
	await addNote(page, page, { title: 'What I really know', text: 'Sam is the Imp' });

	// New ones start from a dashed "+ New note" at the end of each list, not a header button
	// (Trevor, 2026-10-24).
	await expect(noteRows(page).last().locator('xpath=following-sibling::li')).toHaveCount(1);
	await expect(page.getByTestId('new-note')).toHaveCSS('border-style', 'dashed');
	await expect(page.getByTestId('new-pad')).toHaveCSS('border-style', 'dashed');
	await expect(page.getByRole('button', { name: 'New note' })).toHaveCount(1);
	await expect(page.getByRole('button', { name: 'New pad' })).toHaveCount(1);
	await addNote(page, page, { title: 'My bluff', text: 'Chef: 0' });
	await expect(noteRows(page)).toHaveCount(2);

	await expect
		.poll(async () => (await storedNotes(page)).map((n) => n.title))
		.toEqual(['What I really know', 'My bluff']);
	await page.reload();
	await openNotes(page);
	await expectNotes(page, ['What I really know: Sam is the Imp', 'My bluff: Chef: 0']);

	// An edit in place is kept too.
	await rewriteNote(page, noteRows(page).last(), 'Chef: 1');
	await expectNotes(page, ['What I really know: Sam is the Imp', 'My bluff: Chef: 1']);

	// Every delete is the red trash can alone, no text (Trevor, 2026-10-17), at the end of the
	// note's title line.
	const del = noteRows(page).last().getByRole('button', { name: 'Delete note' });
	await expect(del).toHaveText('');
	await expect(del.locator('[data-icon]')).toBeVisible();
	const box = (await del.boundingBox())!;
	expect(box.width).toBeGreaterThanOrEqual(44);
	expect(box.height).toBeGreaterThanOrEqual(44);
	const colours = await del.evaluate((el) => {
		const probe = document.createElement('span');
		probe.style.color = 'var(--evil-text)';
		el.append(probe);
		const evil = getComputedStyle(probe).color;
		probe.remove();
		return { own: getComputedStyle(el).color, evil };
	});
	expect(colours.own).toBe(colours.evil);
	await del.tap();
	const confirm = page.getByRole('alertdialog', { name: 'Delete this note?' });
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(noteRows(page)).toHaveCount(1);
});

test('a note is written in its row, its formatting tools over its buttons', async ({ page }) => {
	// Trevor (2026-11-02): notes edited in-line instead of opened; the row keeps its height,
	// the tools taking the place of the eye and trash while the text is written.
	await openNotes(page);
	await addNote(page, page, { title: 'Night 1', text: 'Chef: 0' });
	const row = noteRows(page).first();
	const hide = row.getByRole('button', { name: 'Hide contents' });
	const bold = row.getByRole('button', { name: 'Bold' });
	await expect(hide).toBeVisible();
	await expect(bold).toBeHidden();
	const before = (await row.boundingBox())!;
	await noteText(row).tap();
	await expect(bold).toBeVisible();
	await expect(hide).toBeHidden();
	const tools = (await row.getByRole('toolbar').boundingBox())!;
	const title = (await noteTitle(row).boundingBox())!;
	// On the title's line, and the row no taller.
	expect(Math.abs(tools.y + tools.height / 2 - (title.y + title.height / 2))).toBeLessThan(4);
	expect((await row.boundingBox())!.height).toBeCloseTo(before.height, 0);
	await page.screenshot({ path: `test-results/note-inline-${test.info().project.name}.png` });
	await leaveNote(page);
	await expect(hide).toBeVisible();
	await expect(bold).toBeHidden();
});

test('each script keeps its own notebook', async ({ page }) => {
	await openNotes(page);
	await addNote(page, page, { title: 'TB' });
	await expect.poll(async () => (await storedNotes(page)).map((n) => n.title)).toEqual(['TB']);

	// Players have no Change script button (Trevor): the script comes from /scripts or a link.
	await expect(page.getByRole('link', { name: 'Change script' })).toHaveCount(0);
	await page.goto(`/play#e=bmr`);
	await expect(page.getByRole('heading', { name: 'Bad Moon Rising', level: 1 })).toBeVisible();
	// A new script starts its own notebook, with no notes; Trouble Brewing's is kept.
	await expect(page.getByRole('button', { name: 'New note' })).toBeVisible();
	await expect(noteRows(page)).toHaveCount(0);
	await page.goto('/play#e=tb');
	await openNotes(page);
	await expectNotes(page, ['TB']);
});

test('a homebrew character from a loaded script shows as a badge with its ability', async ({
	page
}) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
				'chef',
				{
					id: 'stormwarden',
					name: 'Storm Warden',
					team: 'townsfolk',
					ability: 'Each night, choose a player: they are safe from the Demon tonight.'
				},
				'imp'
			])
		)
	});
	await expect(page.getByTestId('script-details-name')).toHaveText('Storm Front');
	await page.goto('/play');
	await expect(page.getByRole('heading', { name: 'Storm Front', level: 1 })).toBeVisible();
	const row = page.locator('[data-character="stormwarden"]');
	await expect(row.getByRole('button', { name: /Storm Warden/ })).toBeVisible();
	await expect(row).toContainText('safe from the Demon tonight');
});

test('a shared /play link opens its script, and the script can be shared on', async ({ page }) => {
	const shared = [
		{ id: '_meta', name: 'Pass The Phone', author: 'Trevor' },
		'chef',
		'empath',
		'imp'
	];
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	await expect(page.getByRole('heading', { name: 'Pass The Phone', level: 1 })).toBeVisible();
	await expect(page.getByTestId('script-byline')).toHaveText('by Trevor');
	await expect(page.locator('[data-character]')).toHaveCount(3);
	// The hash is cleared once the script is loaded.
	await expect(page).toHaveURL(/\/play$/);
	await expect(page.getByRole('button', { name: 'Share script' })).toBeEnabled();

	// Opened fresh from another page, as from a QR code.
	const other = [{ id: '_meta', name: 'Second Script' }, 'washerwoman', 'imp'];
	await page.goto('/');
	await page.goto(`/play#s=${await encodeSharedScript(other)}`);
	await expect(page.getByRole('heading', { name: 'Second Script', level: 1 })).toBeVisible();
});

test('a short script name shares the buttons\u2019 row, a long one goes under them', async ({
	page
}) => {
	// Trevor, 2026-11-01: "if there is space in the front row where there would not be reflow,
	// we do that, otherwise, put it beneath".
	const short = [{ id: '_meta', name: 'TB' }, 'chef', 'empath', 'imp'];
	await page.goto(`/play#s=${await encodeSharedScript(short)}`);
	const header = page.locator('header');
	const cog = page.getByTestId('you-button');
	let title = page.getByRole('heading', { name: 'TB', level: 1 });
	await expect(header.locator('[data-one-row]')).toHaveCount(1);
	expect(
		await expectTitleBesideOrUnder(header, (await title.boundingBox())!, (await cog.boundingBox())!)
	).toBe(true);
	// The row keeps room for Message, which only shows in a room, so joining one never moves
	// the title: the title ends at least a button's width before the first button.
	const first = (await page.getByTestId('sheet-background').boundingBox())!;
	const words = (await title.locator('.title-text').boundingBox())!;
	expect(words.x + words.width).toBeLessThanOrEqual(first.x - first.width);

	const name = 'The Long and Winding Road of Grimbinder Night';
	const long = [{ id: '_meta', name }, 'chef', 'empath', 'imp'];
	await page.goto('/');
	await page.goto(`/play#s=${await encodeSharedScript(long)}`);
	title = page.getByRole('heading', { name, level: 1 });
	await expect(title).toBeVisible();
	await expect(header.locator('[data-one-row]')).toHaveCount(0);
	expect(
		await expectTitleBesideOrUnder(header, (await title.boundingBox())!, (await cog.boundingBox())!)
	).toBe(false);
});

test('a title that only seemed to fit beside the buttons goes under them, never squeezed', async ({
	page
}) => {
	// Trevor, 2026-11-16: a phone measured "Trouble Brewing" as fitting beside five buttons and
	// broke it two letters a line. Here every measure says the words are tiny, as that phone's did.
	await page.addInitScript(() => {
		const rect = Element.prototype.getBoundingClientRect;
		Element.prototype.getBoundingClientRect = function (this: Element) {
			const box = rect.call(this);
			const measuring =
				this instanceof HTMLElement &&
				this.classList.contains('title-text') &&
				this.style.whiteSpace === 'nowrap';
			return measuring ? new DOMRect(box.x, box.y, 1, box.height) : box;
		};
	});
	await page.goto('/play#e=tb');
	const title = page.getByRole('heading', { name: 'Trouble Brewing', level: 1 });
	await expect(title).toBeVisible();
	// The words on one line at their full size, wherever the title ends up.
	await expect
		.poll(() =>
			title.locator('.title-text').evaluate((words: HTMLElement) => {
				const line = parseFloat(getComputedStyle(words).lineHeight);
				const fit = parseFloat(words.style.getPropertyValue('--fit') || '1');
				return words.getBoundingClientRect().height < line * 1.5 && fit === 1;
			})
		)
		.toBe(true);
	const header = page.locator('header');
	await expectTitleBesideOrUnder(
		header,
		(await title.boundingBox())!,
		(await page.getByTestId('you-button').boundingBox())!
	);
});

test("the Grim tab's board and its reminder tray fit above the tab bar, with no scrolling", async ({
	page
}) => {
	// Trevor, 2026-11-16 (B): the tray sat behind the tab bar until the page was scrolled. On
	// Trevor's phone's screen; a shorter one keeps 60dvh of ring and scrolls rather than crowd
	// the seats under a token in hand.
	if (test.info().project.name === 'phone') await page.setViewportSize({ width: 448, height: 997 });
	await page.goto('/play#e=tb');
	await page.getByRole('tab', { name: 'Grim' }).tap();
	const town = page.getByTestId('player-grim');
	const bar = page.locator('[data-bottom-bar]');
	// The tray is the town's foot (tray-ring.ts), so the town's bottom is the tray's.
	await expect(async () => {
		const box = (await town.boundingBox())!;
		const barBox = (await bar.boundingBox())!;
		expect(box.y + box.height).toBeLessThanOrEqual(barBox.y + 1);
	}).toPass();
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('the header shares the script from an icon and has no Code button', async ({ page }) => {
	const shared = [{ id: '_meta', name: 'Code Night' }, 'chef', 'empath', 'imp'];
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	await expect(page.getByRole('heading', { name: 'Code Night', level: 1 })).toBeVisible();
	// No author in the script: the byline is left out, not "None" (Trevor, 2026-10-17).
	await expect(page.getByTestId('script-byline')).toHaveCount(0);
	// Players are already in a script, so there is no code to enter here (Trevor, 2026-10-16).
	await expect(page.getByRole('button', { name: 'Code', exact: true })).toHaveCount(0);
	// Print and Share sit on one line, phones included (Trevor, 2026-10-19): above the title on
	// a phone (2026-10-26), beside it on a wider screen (2026-10-31).
	const title = await page.getByRole('heading', { name: 'Code Night', level: 1 }).boundingBox();
	for (const name of ['Print script', 'Share script']) {
		const icon = await page.getByRole('button', { name }).boundingBox();
		await expectTitleBesideOrUnder(page.locator('header'), title!, icon!);
	}
	await page.getByRole('button', { name: 'Share script' }).tap();
	const qr = page.getByRole('dialog', { name: 'Share', exact: true });
	await expect(qr.getByTestId('share-url')).toHaveValue(/\/play#c=\d{6}$/);
	await expect(qr.getByTestId('share-digits')).toHaveCount(0);
	await expect(qr.getByTestId('script-byline')).toHaveCount(0);
});

test('the share screen names the script, its author and its version', async ({ page }) => {
	const shared = [
		{ id: '_meta', name: 'Signed Night', author: 'Trevor', version: '1.2' },
		'chef',
		'imp'
	];
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	await page.getByRole('button', { name: 'Share script' }).tap();
	// Trevor, 2026-10-18: name, author and version (when there is one) on the share screen.
	// Titled just "Share", with the script's name under it as /play's header has it (Trevor,
	// 2026-10-27).
	const dialog = page.getByRole('dialog', { name: 'Share', exact: true });
	await expect(dialog.getByRole('heading', { name: 'Signed Night', level: 3 })).toBeVisible();
	await expect(dialog.getByTestId('script-byline')).toHaveText('by Trevor · v1.2');
});

test('a shared link with problems opens the Script check first', async ({ page }) => {
	const shared = [{ id: '_meta', name: 'Typo Script' }, 'chef', 'fortune_teler', 'imp'];
	await page.goto('/');
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	const check = page.getByRole('dialog', { name: 'Script check' });
	await expect(check).toContainText('Did you mean Fortune Teller');
	await check.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('heading', { name: 'Typo Script', level: 1 })).toBeVisible();
	await expect(page.locator('[data-character]')).toHaveCount(2);
});

test('each note can hide its contents', async ({ page }) => {
	await openNotes(page);
	await addNote(page, page, { title: 'Evil team', text: 'Sam is the Imp' });
	const row = noteRows(page);
	await expectNotes(page, ['Evil team: Sam is the Imp']);

	// Each note has its own switch (Trevor, 2026-10-17), not a setting, and it is the same
	// one as a scratch pad's, beside the title (Trevor, 2026-10-18).
	const hide = row.getByRole('button', { name: 'Hide contents' });
	await expect(hide).toHaveAttribute('aria-pressed', 'false');
	await hide.tap();
	await expect(hide).toHaveAttribute('aria-pressed', 'true');

	// The title stays so notes can be found; the text is hidden (Trevor, 2026-10-16).
	await expectNotes(page, ['Evil team: Hidden']);
	await expect(row).not.toContainText('Sam is the Imp');
	// Kept after a reload.
	await expect.poll(() => storedNotes(page)).toEqual([{ title: 'Evil team', hidden: true }]);
	await page.reload();
	await openNotes(page);
	await expectNotes(page, ['Evil team: Hidden']);
	// The eye shows it again.
	await hide.tap();
	await expectNotes(page, ['Evil team: Sam is the Imp']);
	// The old Settings switch is gone.
	await openSettings(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Player', exact: true })
		.tap();
	await expect(settings.getByText('Hide note contents')).toHaveCount(0);
});

test('Enter in a note title closes the keyboard', async ({ page }) => {
	await openNotes(page);
	await page.getByRole('button', { name: 'New note' }).tap();
	const title = noteTitle(newNoteRow(page));
	await title.fill('Bluff');
	await title.press('Enter');
	// Kept, and nothing in the note has focus any more.
	await expectNotes(page, ['Bluff']);
	await expect(noteTitle(noteRows(page).first())).not.toBeFocused();
	expect(await page.evaluate(() => document.activeElement?.closest('[data-note]'))).toBeNull();
	// Note text is multi-line: Enter is a new line there.
	const text = noteText(noteRows(page).first());
	await text.fill('one');
	await text.press('Enter');
	await text.pressSequentially('two');
	await expect.poll(lines(text)).toBe('one\ntwo');
});

test('a script character is its icon in a ring, with its name on a band out of the ring’s top', async ({
	page
}) => {
	// Trevor, 2026-10-28: the icons were "kind of hidden"; a ring of the alignment's colour, a
	// band of it across the row with the name, the ability under the band.
	const chef = page.locator('[data-character="chef"]');
	const ring = chef.locator('.ring');
	const band = chef.locator('.band');
	await expect(band).toContainText('Chef');
	await expect(ring.locator('img')).toBeVisible();
	const [r, b] = [(await ring.boundingBox())!, (await band.boundingBox())!];
	expect(r.height).toBeGreaterThanOrEqual(44);
	expect(Math.abs(b.y - r.y)).toBeLessThan(1);
	expect(b.x + b.width).toBeGreaterThan(r.x + r.width * 2);
	const colours = async (row: typeof chef) => ({
		ring: await row.locator('.ring').evaluate((el) => getComputedStyle(el).borderTopColor),
		band: await row.locator('.band').evaluate((el) => getComputedStyle(el).backgroundColor)
	});
	const good = await colours(chef);
	expect(good.ring).toBe(good.band);
	const evil = await colours(page.locator('[data-character="imp"]'));
	expect(evil.ring).toBe(evil.band);
	expect(evil.ring).not.toBe(good.ring);
	await ring.tap();
	await expect(page.getByRole('dialog', { name: 'Chef' })).toBeVisible();
});

test('a jinxed character shows its partners beside its name, and tapping shows the jinx', async ({
	page
}) => {
	const shared = [{ id: '_meta', name: 'Jinx Night' }, 'alchemist', 'chef', 'marionette', 'imp'];
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	await expect(page.getByRole('heading', { name: 'Jinx Night', level: 1 })).toBeVisible();
	// TPI jinx: Alchemist and Marionette (wiki: Djinn's Jinxes list).
	const mark = page.locator('[data-character="alchemist"] [data-testid="jinx-mark"]');
	await expect(mark).toHaveAccessibleName('Jinxed with Marionette');
	await expect(page.locator('[data-character="chef"] [data-testid="jinx-mark"]')).toHaveCount(0);
	await mark.tap();
	const dialog = page.getByRole('dialog', { name: 'Jinxes' });
	await expect(dialog).toContainText('Marionette ability');
	// A faint line under each jinx (Trevor, 2026-10-18).
	const line = await dialog
		.locator('li')
		.first()
		.evaluate((li) => getComputedStyle(li).borderBottomStyle);
	expect(line).toBe('solid');
});

// Trevor, 2026-11-16: the Djinn's rule is the Jinxes section, so the sheet leaves it out of
// Fabled, as the printed sheet does, until Settings > Player shows it.
// https://wiki.bloodontheclocktower.com/Djinn
// Wiki: "The Djinn’s special rule is described by the Script Tool online, and is printed out automatically when you create a script with a character combination that is jinxed."
test('the script sheet leaves out the Djinn until Settings shows it', async ({ page }) => {
	const shared = [
		{ id: '_meta', name: 'Djinn Sheet' },
		'spy',
		'magician',
		'imp',
		'djinn',
		'sentinel'
	];
	await page.goto(`/play#s=${await encodeSharedScript(shared)}`);
	await expect(page.getByRole('heading', { name: 'Djinn Sheet', level: 1 })).toBeVisible();
	const copy = page.getByTestId('script-copy');
	await expect(copy.locator('[data-character="sentinel"]')).toHaveCount(1);
	await expect(copy.locator('[data-character="djinn"]')).toHaveCount(0);
	await expect(copy.getByRole('button', { name: /^Jinxes/ })).toBeVisible();

	const settings = await openCogSettings(page);
	const sections = settings.getByRole('navigation', { name: 'Settings sections' });
	await sections.getByRole('button', { name: 'Player', exact: true }).tap();
	await settings.getByText('Djinn on script sheets', { exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
	await expect(copy.locator('[data-character="djinn"]')).toHaveCount(1);
});

test('the title line’s sheet background, Print, Share and settings cog are one kind of button', async ({
	page
}) => {
	// Trevor, 2026-10-26: the paint bucket "should be the same as other buttons it is in the same
	// line as"; then "Settings cog should be like other buttons for players".
	const row = page.getByRole('banner').or(page.locator('header')).first();
	await expectMatchingIconRow(row, [
		'Sheet background',
		'Print script',
		'Share script',
		'Settings'
	]);
	// The script's name clear of the buttons: under them on a phone, beside them on a wider
	// screen (Trevor, 2026-10-26 and 2026-10-31).
	const cog = (await row.getByTestId('you-button').boundingBox())!;
	const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
	await expectTitleBesideOrUnder(page.locator('header'), title, cog);
});

test('the Script sheet is always Normal on screen, with no layout setting', async ({ page }) => {
	// Trevor, 2026-10-27: "Compact and super compact modes suck. Remove for now". A phone that
	// picked one before goes back to Normal; printing still fits a page its own way.
	await page.evaluate(() =>
		localStorage.setItem('grim-games:player-settings:v1', JSON.stringify({ density: 'super' }))
	);
	await page.reload();
	await expect(page.locator('[data-density="normal"]')).toBeVisible();
	await expect(page.locator('[data-density="super"]')).toHaveCount(0);
	const settings = await openPlayerSettings(page);
	await expect(settings.getByRole('combobox', { name: 'Script sheet layout' })).toHaveCount(0);
	await expect(settings.getByRole('combobox', { name: 'Sheet background' })).toBeVisible();
	await expect(settings.getByRole('combobox', { name: 'Script sheet layout' })).toHaveCount(0);
});

test('the sheet background colours the whole player screen, its dialogs included', async ({
	page
}) => {
	const page_ = page.locator('html');
	await expect(page_).toHaveCSS('background-color', 'rgb(20, 11, 11)');
	await openSettings(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Player', exact: true })
		.tap();
	await settings.getByRole('combobox', { name: 'Sheet background' }).tap();
	await page.getByRole('option', { name: 'Off-white', exact: true }).tap();
	// Settings, a dialog over the player screen, follows at once (Trevor, 2026-10-25).
	await expect(settings).toHaveCSS('color', 'rgb(27, 27, 27)');
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(page_).toHaveCSS('background-color', 'rgb(255, 255, 255)');
	await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#ffffff');
	await page.reload();
	await expect(page_).toHaveCSS('background-color', 'rgb(255, 255, 255)');
	// Other screens keep the app theme.
	await page.goto('/about');
	await expect(page_).toHaveCSS('background-color', 'rgb(20, 11, 11)');
	// Join game too, until a game is open (Trevor, 2026-10-28).
	await page.goto('/join');
	await expect(page.getByRole('heading', { name: 'Join game', level: 1 })).toBeVisible();
	await expect(page_).toHaveCSS('background-color', 'rgb(20, 11, 11)');
});

test('the room this phone joined is one row over the tabs, and Share hands it on', async ({
	page,
	browser
}, testInfo) => {
	// Plan J12 (Trevor, 2026-10-23): no Room tab. Before joining, /play has no room row.
	await expect(page.getByRole('tab', { name: 'Room' })).toHaveCount(0);
	await expect(page.getByTestId('player-status-row')).toHaveCount(0);

	// The Storyteller opens a room on another device.
	const st = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await st.goto('/new');
	await st
		.getByRole('radiogroup', { name: 'Script' })
		.getByText('Trouble Brewing', { exact: true })
		.tap();
	await st.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(st);
	await st.goto(`${new URL(st.url()).pathname}/room`);
	await expect(st.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(st.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const shown = (await st.getByTestId('share-code').textContent())!;
	const code = shown.replace(/\s/g, '');

	// Joining lands on the grim while there is a seat to pick (Trevor, 2026-11-16), with the
	// room's row over the tabs; You on the title line takes a name (plan E2).
	await page.goto(`/join/${code}`);
	const row = page.getByTestId('join-status');
	await expectInRoom(page);
	// No "set your name" box at the top, not even before a name (Trevor, 2026-10-27: "I just
	// want that whole thing gone").
	await expect(row).toBeHidden();
	await expect(page.getByRole('tab', { name: 'Grim' })).toHaveAttribute('aria-selected', 'true');
	const sheet = await openProfile(page);
	// The name has its own modal with Save; Settings' other rows change at once (Trevor,
	// 2026-10-27).
	await expect(sheet.getByRole('button', { name: 'Save' })).toHaveCount(0);
	await setPlayerName(page, 'Alex');
	await expect(sheet.getByTestId('player-name')).toHaveText('Alex');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expectInRoom(page);
	// The cog at the top is named for it (plan E2), and the empty room box leaves the row
	// (Trevor, 2026-10-26: "remove the empty space next to the game state tracker").
	await expect(page.getByRole('button', { name: 'Settings: Alex' })).toBeVisible();
	await expect(row).toBeHidden();

	// The cog stays at the top of every tab.
	await openNotes(page);
	await expect(page.getByRole('button', { name: 'Settings: Alex' })).toBeVisible();

	// Share script hands on the room's link and code (plan J20).
	await page.getByRole('button', { name: 'Share script' }).tap();
	const share = page.getByRole('dialog', { name: 'Share', exact: true });
	await expect(share.getByTestId('share-code')).toHaveText(shown);
	// The logo in the QR code's middle, and beside the name under the title (Trevor, 2026-10-27).
	await expect(share.getByTestId('script-logo')).toHaveCount(2);
	for (const logo of await share.getByTestId('script-logo').all())
		await expect(logo).toHaveAttribute('data-logo', '/data/logos/tb.webp');
	await expect(share.getByTestId('share-script')).toContainText('Trouble Brewing');
	await expect(share.getByTestId('share-url')).toHaveValue(new RegExp(`/join#${code}$`));
	await share.getByRole('button', { name: 'Close' }).tap();

	// /play itself shows the same room, while the phone is in it.
	await page.goto('/play');
	await expectInRoom(page);
	await expect(page.getByRole('button', { name: 'Settings: Alex' })).toBeVisible();
	await st.context().close();
});
