import { expect, test, type Page } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { openInfoTokens } from './toolbar.ts';
import { openPane } from './players.ts';

// The info-token sheet the grimoire board opens from its header (Trevor, 2026-10-16).

async function openSheet(page: Page, name = 'Info tokens') {
	await page.goto('/spikes/info-tokens');
	await page.getByRole('button', { name, exact: true }).tap();
	await expect(page.getByRole('button', { name: 'This is the Demon', exact: true })).toBeVisible();
}

const shown = (page: Page) => page.locator('[data-testid="show-to-player"][open]');

test('"This is the Demon" is shown at once, for the Storyteller to point', async ({ page }) => {
	await openSheet(page);
	// No search box: too few cards for it to help (Trevor, 2026-10-16).
	await expect(page.getByRole('searchbox', { name: 'Search info tokens' })).toHaveCount(0);
	await page.getByRole('button', { name: 'This is the Demon', exact: true }).tap();
	await expect(shown(page).getByRole('heading')).toHaveText('This is the Demon');
	await shown(page).getByRole('button', { name: 'Close' }).tap();
	// The sheet comes back, at the list, for the next card.
	await expect(page.getByRole('button', { name: 'This is the Demon', exact: true })).toBeVisible();
});

test('"not in play" with no bluffs yet opens the bluff picker', async ({ page }) => {
	await openSheet(page);
	await page.getByRole('button', { name: 'These characters are not in play', exact: true }).tap();
	await expect(page.getByTestId('bluff-picker')).toHaveText('Bluff picker opened');
});

test('"not in play" asks which bluff set when there are several', async ({ page }) => {
	await openSheet(page, 'Info tokens (two bluff sets)');
	await page.getByRole('button', { name: 'These characters are not in play', exact: true }).tap();
	await page.getByRole('list', { name: 'Bluff sets' }).getByRole('button', { name: /Set 2/ }).tap();
	await expect(shown(page)).toContainText('Empath');
	await expect(shown(page)).toContainText('Slayer');
	await expect(shown(page)).not.toContainText('Chef');
});

test("tapping a character's icon in the picker chooses it, like the rest of its row", async ({
	page
}) => {
	await openSheet(page);
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Empath');
	const row = page
		.getByTestId('character-picker')
		.locator('.ring-row:has(button[data-character-id="empath"])');
	// Trevor, 2026-11-15: the icon once opened the character's info and still took the tap.
	// A tap where the icon is drawn, landing on whatever is there.
	const ring = await row.locator('.ring').boundingBox();
	if (!ring) throw new Error('No icon');
	await page.touchscreen.tap(ring.x + ring.width / 2, ring.y + ring.height / 2);
	await expect(row.getByRole('button', { name: 'Empath', exact: true })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(shown(page).getByRole('img', { name: /Empath token/ })).toBeVisible();
});

test('the sheet shows a character card and edits and deletes a custom card', async ({ page }) => {
	await openSheet(page);
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Empath');
	await page.getByRole('button', { name: 'Empath', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(shown(page).getByRole('img', { name: /Empath token/ })).toBeVisible();
	await shown(page).getByRole('button', { name: 'Close' }).tap();

	await page.getByRole('button', { name: 'New info token' }).tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You are **cursed**');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await page.getByRole('button', { name: 'Edit You are cursed' }).tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You are **hexed**');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await page.getByRole('button', { name: 'You are hexed', exact: true }).tap();
	await expect(shown(page).locator('strong')).toHaveText('hexed');
	await shown(page).getByRole('button', { name: 'Close' }).tap();

	await page.getByRole('button', { name: 'Delete You are hexed' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'You are hexed', exact: true })).toHaveCount(0);
	// No Undo on the info screens (Trevor, 2026-10-16): the confirm is the safeguard.
	await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test("each card's + adds it to cards shown together, which can be reordered", async ({ page }) => {
	await openSheet(page);
	// A madness card of the Storyteller's own that asks for a character.
	await page.getByRole('button', { name: 'New info token' }).tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You are **mad** that you are');
	await page.getByRole('combobox', { name: 'Characters to show' }).tap();
	await page.getByRole('option', { name: 'Exactly', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	// No mode switch: a tap shows a card, its + adds it (Trevor, 2026-10-16).
	await expect(page.getByRole('radiogroup', { name: 'How cards are shown' })).toHaveCount(0);
	await page
		.getByRole('button', { name: 'Add You are mad that you are to the cards to show' })
		.tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Empath');
	await page.getByRole('button', { name: 'Empath', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await page
		.getByRole('button', { name: 'Add This character selected you to the cards to show' })
		.tap();
	await page.getByRole('searchbox', { name: 'Search characters' }).fill('Chef');
	await page.getByRole('button', { name: 'Chef', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	// Added in the wrong order, then moved up.
	const list = page.getByTestId('chain-list');
	await expect(list.getByRole('listitem').first()).toContainText('1. You are mad that you are');
	await expect(
		list.getByRole('button', { name: /^Move You are mad that you are .* up$/ })
	).toBeDisabled();
	await list.getByRole('button', { name: /^Move This character selected you .* up$/ }).tap();
	await expect(list.getByRole('listitem').first()).toContainText('1. This character selected you');
	// The chosen character as a badge under the card's words.
	await expect(list.getByRole('listitem').first().getByText('Chef', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Show 2 cards' }).tap();

	// Two cards: both on screen at once, no swiping.
	const view = shown(page);
	await expect(view.getByRole('region', { name: 'Card 1 of 2' })).toContainText(
		'This character selected you'
	);
	await expect(view.getByRole('region', { name: 'Card 1 of 2' })).toBeInViewport();
	await expect(view.getByRole('region', { name: 'Card 2 of 2' })).toBeInViewport();
	await expect(view.getByRole('region', { name: 'Card 2 of 2' }).locator('strong')).toHaveText(
		'mad'
	);
	await expect(view.getByRole('button', { name: 'Next card' })).toHaveCount(0);
	await view.getByRole('button', { name: 'Close' }).tap();

	// More than three cards are swiped through.
	// Centred first: Playwright scrolls a + only to the edge, where the cards to show cover it.
	for (const name of ['This is the Demon', 'These are your Minions']) {
		const add = page.getByRole('button', { name: `Add ${name} to the cards to show` });
		await add.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await add.tap();
	}
	await page.getByRole('button', { name: 'Show 4 cards' }).tap();
	await expect(view.getByRole('region', { name: 'Card 1 of 4' })).toBeInViewport();
	await view.getByRole('button', { name: 'Next card' }).tap();
	await expect(view.getByRole('region', { name: 'Card 2 of 4' })).toBeInViewport();
	await view.getByRole('button', { name: 'Close' }).tap();

	// The red bin clears them.
	await page.getByRole('button', { name: 'Clear the cards to show' }).tap();
	await expect(page.getByTestId('chain-list')).toHaveCount(0);
});

test('character cards load only for characters on the script', async ({ page }) => {
	// Trouble Brewing has no Mezepheles, so there is no secret word card.
	await openSheet(page);
	await expect(
		page
			.getByRole('dialog', { name: 'Info tokens' })
			.getByRole('button', { name: 'Character-Specific', exact: true })
	).toBeVisible();
	await expect(page.getByRole('button', { name: /^Your Secret Word/ })).toHaveCount(0);
});

test('a card to show with long character names keeps the sheet its width', async ({ page }) => {
	// A game's Demon bluffs with long names, then "not in play" added to the cards to show.
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await openPane(page, 'Bluffs');
	await page.getByRole('button', { name: 'Choose' }).first().tap();
	const names = ['Fortune Teller', 'Washerwoman', 'Investigator'];
	for (const name of names)
		await page
			.getByRole('group', { name: 'Bluff characters' })
			.getByRole('button', { name: new RegExp(`^${name}`) })
			.tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await page.keyboard.press('Escape');
	await openInfoTokens(page);
	await page
		.getByRole('button', { name: 'Add These characters are not in play to the cards to show' })
		.tap();

	// The characters wrap as badges under the card; nothing goes off the side.
	const chain = page.getByTestId('chain-list');
	for (const name of names) await expect(chain.getByText(name, { exact: true })).toBeVisible();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	const overflow = await sheet.evaluate((el) =>
		[el, ...el.querySelectorAll('*')].some(
			(e) =>
				e.scrollWidth > e.clientWidth + 1 &&
				getComputedStyle(e).overflowX !== 'visible' &&
				!e.classList.contains('chain-text')
		)
	);
	expect(overflow).toBe(false);
	const box = await sheet.boundingBox();
	const show = await page.getByRole('button', { name: /^Show 1/ }).boundingBox();
	expect(show!.x + show!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
});

test('"not in play" on the info tokens page uses the bluff picker, with its toggle and Random', async ({
	page
}) => {
	// Trevor, 2026-10-18: the same picker as the Demon bluffs, Random included. Good
	// characters only, with no filter to change it (Trevor, 2026-10-19).
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'These characters are not in play', exact: true }).tap();
	await expect(page.getByRole('combobox', { name: 'Characters' })).toHaveCount(0);
	// On from the start (Trevor, 2026-10-20).
	await expect(page.getByRole('checkbox', { name: 'Not in play only' })).toBeChecked();
	// Good characters only: no evil type is listed.
	await expect(page.getByRole('heading', { name: 'Minions' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Demons' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Townsfolk' })).toBeVisible();
	await page.getByRole('button', { name: 'Random', exact: true }).tap();
	const chosen = page.getByRole('list', { name: 'Chosen' });
	await expect(chosen.locator('[data-character-id]')).toHaveCount(3);
});

test("the board sheet's quick card opens from its header, beside the X", async ({ page }) => {
	await openSheet(page);
	// Not in the list (Trevor, 2026-10-18).
	await expect(page.getByRole('heading', { name: 'Quick card' })).toHaveCount(0);
	const quick = page.getByRole('button', { name: 'Quick card', exact: true });
	// Edged like the other buttons, so it reads as one to tap (Trevor, 2026-10-20).
	expect(await quick.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
	await quick.tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You may not speak');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(shown(page).getByRole('heading')).toHaveText('You may not speak');
});

test("the quick card's preview shows the whole card", async ({ page }) => {
	// Trevor (2026-10-30): the preview had lost its box and showed a clipped sliver.
	await openSheet(page);
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You may not speak');
	const preview = page.getByRole('figure', { name: 'Preview' });
	const heading = preview.getByRole('heading', { name: 'You may not speak' });
	await expect(heading).toBeVisible();
	const box = (await preview.boundingBox())!;
	const text = (await heading.boundingBox())!;
	expect(text.y).toBeGreaterThanOrEqual(box.y);
	expect(text.y + text.height).toBeLessThanOrEqual(box.y + box.height);
	// A real box, not a sliver; the words grow to fill it (Trevor, 2026-11-14).
	const rem = await page.evaluate(() =>
		parseFloat(getComputedStyle(document.documentElement).fontSize)
	);
	expect(box.height).toBeGreaterThan(6 * rem);
});

test("a long quick card's preview fits every word", async ({ page }) => {
	// Trevor (2026-10-31): after a long enough message the preview cut it off.
	await openSheet(page);
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	const words =
		'Tonight you learn that one of your neighbours is lying to you, and that the Demon sat ' +
		'beside them on the first night; tell nobody, or something bad will happen to you.';
	await page.getByRole('textbox', { name: 'Text' }).fill(words);
	const preview = page.getByRole('figure', { name: 'Preview' });
	const heading = preview.getByRole('heading');
	await expect(heading).toHaveText(words);
	const box = (await preview.boundingBox())!;
	const text = (await heading.boundingBox())!;
	expect(text.y).toBeGreaterThanOrEqual(box.y);
	expect(text.y + text.height).toBeLessThanOrEqual(box.y + box.height + 1);
	// Its fields stay on screen below (or beside) it.
	await expect(page.getByRole('textbox', { name: 'Text' })).toBeInViewport();
});

test('closing a shown quick card goes back to it, its words kept', async ({ page }) => {
	// Trevor (2026-10-31): a mistake shouldn't mean typing the whole card again.
	await openSheet(page);
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	await page.getByRole('textbox', { name: 'Text' }).fill('You may not spaek');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await shown(page).getByRole('button', { name: 'Close' }).tap();
	const text = page.getByRole('textbox', { name: 'Text' });
	await expect(text).toHaveText('You may not spaek');
	await text.fill('You may not speak');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(shown(page).getByRole('heading')).toHaveText('You may not speak');
	await shown(page).getByRole('button', { name: 'Close' }).tap();
	// Cancel leaves it, back to the list; the next quick card starts empty.
	await page.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page.getByRole('button', { name: 'This is the Demon', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	await expect(page.getByRole('textbox', { name: 'Text' })).toHaveText('');
});

test('a quick card can hold a typed list, shown on its lines', async ({ page }) => {
	// Trevor (2026-10-31): cards use the notes' text box, lists and all.
	await openSheet(page);
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	await page.getByRole('textbox', { name: 'Text' }).tap();
	await page.keyboard.type('You learn:');
	await page.keyboard.press('Enter');
	await page.keyboard.type('1. Ana is good');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Ben is evil');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const heading = shown(page).getByRole('heading');
	await expect
		.poll(() => heading.evaluate((el) => (el as HTMLElement).innerText))
		.toBe('You learn:\n1. Ana is good\n2. Ben is evil');
});

test("a quick card's wrap tool keeps each typed line whole", async ({ page }) => {
	// Trevor (2026-11-18, picked A): a wrap tool in the text tools row, on at first.
	await openSheet(page);
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	const wrap = page.getByRole('button', { name: 'Wrap lines' });
	await expect(wrap).toHaveAttribute('aria-pressed', 'true');
	const text = page.getByRole('textbox', { name: 'Text' });
	await text.tap();
	await page.keyboard.type('You learn:');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Ana is the Washerwoman');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Ben is the Imp');
	await wrap.tap();
	await expect(wrap).toHaveAttribute('aria-pressed', 'false');
	// Rendered lines, from the heading's height and its line height.
	const lines = (heading: import('@playwright/test').Locator) =>
		heading.evaluate((el) => {
			const style = getComputedStyle(el);
			return Math.round(el.getBoundingClientRect().height / parseFloat(style.lineHeight));
		});
	// The preview and the shown card both keep the three typed lines, every word in sight.
	const preview = page.getByRole('figure', { name: 'Preview' }).getByRole('heading');
	await expect.poll(() => lines(preview)).toBe(3);
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const heading = shown(page).getByRole('heading');
	await expect.poll(() => lines(heading)).toBe(3);
	expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	// Closing goes back to the card, still unwrapped; the next quick card wraps again.
	await shown(page).getByRole('button', { name: 'Close' }).tap();
	await expect(wrap).toHaveAttribute('aria-pressed', 'false');
	await page.getByRole('button', { name: 'Cancel' }).tap();
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	await expect(wrap).toHaveAttribute('aria-pressed', 'true');
});

test('a quick card can be added to the cards to show with others', async ({ page }) => {
	// Trevor (2026-10-25): a quick card goes in with other cards, like each tile's +.
	await openSheet(page);
	await page.getByRole('button', { name: 'Add This is the Demon to the cards to show' }).tap();
	await page.getByRole('button', { name: 'Quick card', exact: true }).tap();
	const add = page.getByRole('button', { name: 'Custom Info Token' });
	// Held in place, usable once there are words.
	await expect(add).toBeDisabled();
	await page.getByRole('textbox', { name: 'Text' }).fill('You may not speak');
	await add.tap();
	const chain = page.getByTestId('chain-list');
	await expect(chain.getByRole('listitem').first()).toContainText('1. This is the Demon');
	await expect(chain.getByRole('listitem').nth(1)).toContainText('2. You may not speak');
	await page.getByRole('button', { name: 'Show 2 cards' }).tap();
	await expect(shown(page).getByRole('heading')).toHaveText([
		'This is the Demon',
		'You may not speak'
	]);
});

test('opening a card that asks for characters leaves the keyboard closed', async ({ page }) => {
	// Sheets never focus a field when they open (Trevor, 2026-10-19).
	await openSheet(page);
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await expect(search).toBeVisible();
	await expect(search).not.toBeFocused();

	// The same on the Info tokens page.
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await expect(search).toBeVisible();
	await expect(search).not.toBeFocused();
});

test('the cards to show stay on top of the pinned section headers', async ({ page }) => {
	// Trevor, 2026-11-01: section headers slid over the cards to show.
	await openSheet(page);
	for (const name of ['Did you nominate today?', 'Did you vote today?', 'This is the Demon'])
		await page.getByRole('button', { name: `Add ${name} to the cards to show`, exact: true }).tap();
	const rows = page.getByTestId('chain-list').getByRole('listitem');
	await expect(rows).toHaveCount(3);
	// Scroll each header into the bar's band; whatever is drawn at each row is the row.
	const heads = page.locator('[data-scope="drawer"] .head');
	for (let h = 0; h < (await heads.count()); h++) {
		const bar = (await page.getByRole('group', { name: 'Cards to show' }).boundingBox())!;
		await heads.nth(h).evaluate(
			(el, y) => {
				let s = el.parentElement;
				while (s && getComputedStyle(s).overflowY !== 'auto') s = s.parentElement;
				if (s) s.scrollTop += el.getBoundingClientRect().top - y;
			},
			bar.y + bar.height / 2
		);
		// The first two: the frame shows two and a half rows, and scrolls the rest.
		for (let i = 0; i < 2; i++) {
			const covered = await rows.nth(i).evaluate((li) => {
				const r = li.getBoundingClientRect();
				const hit = document.elementFromPoint(r.left + r.width / 4, r.top + r.height / 2);
				return !hit || !li.contains(hit);
			});
			expect(covered).toBe(false);
		}
	}
});

test('type headers scroll under the search and the chosen place, never over them', async ({
	page
}) => {
	// Trevor, 2026-11-02: a closed Outsiders header slid over the "You are" search and its
	// empty place, and the band's ends showed beside the search.
	await openSheet(page);
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	await page.getByRole('button', { name: 'Outsiders' }).tap();
	const head = page.locator('.collapsible > .head', { hasText: 'Outsiders' });
	const slot = page.getByRole('list', { name: 'Chosen' }).locator('li').first();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	for (const target of [slot, search]) {
		const box = (await target.boundingBox())!;
		// Tablets: the chosen place has its own column beside the list.
		const headBox = (await head.boundingBox())!;
		if (box.x + box.width < headBox.x + headBox.width / 2) continue;
		// Scroll the closed header to the middle of what is pinned above the list.
		await head.evaluate(
			(el, y) => {
				let s = el.parentElement;
				while (s && getComputedStyle(s).overflowY !== 'auto') s = s.parentElement;
				if (s) s.scrollTop += el.getBoundingClientRect().top - y;
			},
			box.y + box.height / 2
		);
		const hits = await head.evaluate((el, b) => {
			const points = [
				[b.x + b.width / 2, b.y + b.height / 2],
				// The band reaches into the gutter, past the pinned box's own edge.
				[el.getBoundingClientRect().left + 2, b.y + b.height / 2]
			];
			return points.map(([x, y]) => el.contains(document.elementFromPoint(x, y)));
		}, box);
		expect(hits).toEqual([false, false]);
	}
});

test('no card shows through above a pinned section header', async ({ page }) => {
	// Trevor (2026-11-18): "i can see behind the collapsible menus". A header pinned at the top
	// of the sheet's scroll box covers the box's top padding too, so nothing passes above it.
	await openSheet(page);
	const box = page.getByRole('button', { name: 'This is the Demon', exact: true });
	const scroller = await box.evaluateHandle((el) => {
		for (let node = el.parentElement; node; node = node.parentElement)
			if (getComputedStyle(node).overflowY === 'auto') return node;
		throw new Error('no scroll box');
	});
	await scroller.evaluate((el: Element) => (el.scrollTop = 120));
	await expect
		.poll(() =>
			scroller.evaluate((el: Element) => {
				const head = el.querySelector<HTMLElement>('.head[data-stuck]');
				if (!head) return 'none stuck';
				// What the header fills: itself and the strip it reaches up over (::after).
				const reach = getComputedStyle(head, '::after').height;
				const filledTop = head.getBoundingClientRect().top - (parseFloat(reach) || 0);
				return filledTop <= el.getBoundingClientRect().top + el.clientTop + 0.5;
			})
		)
		.toBe(true);
});
