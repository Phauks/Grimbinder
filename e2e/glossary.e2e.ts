import { expect, test, type Page } from '@playwright/test';
import { openSettingsDialog } from './shell.ts';

/** The Poisoner's row in the Character reference table. */
async function poisonerCard(page: Page) {
	// A fresh load: the link selects the Poisoner when the page opens.
	await page.goto('about:blank');
	await page.goto('/character-analyzer#poisoner');
	const card = page.getByTestId('character-table').locator('tr[data-character="poisoner"]');
	await expect(card).toBeVisible();
	return card;
}

/** Rulebook definitions as the ruleset gives them. */
const POISONED =
	"The player's ability stops working while they are poisoned, but they are not told. The " +
	'Storyteller acts as if the ability works, and any information it gives may be false.';
const STORYTELLER =
	'The person who runs the game. They know every character and decide whatever the rules leave open.';

test('tapping a rules term shows its rulebook definition and button, without moving the page', async ({
	page
}) => {
	// The definition comes with the app: nothing is fetched for it.
	const fetched: string[] = [];
	page.on('request', (request) => {
		if (!new URL(request.url()).host.startsWith('localhost')) fetched.push(request.url());
	});
	const card = await poisonerCard(page);
	const term = card.getByRole('button', { name: 'poisoned: explain rules term' });
	await expect(term).toBeVisible();
	// A dotted underline, so it is not mistaken for a link.
	expect(await term.evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe('dotted');

	// Tap just below the word: the hit area is a full tap target, not only the letters. (Above
	// it, a row's first line sits under the table's sticky header.)
	// Clear of the table's pinned columns, which scroll over a term at their edge.
	await term.scrollIntoViewIfNeeded();
	await term.evaluate((el) => {
		const scroller = el.closest('[role="region"]')!;
		const pinned = scroller.querySelector('th[data-col="name"]')!.getBoundingClientRect();
		scroller.scrollLeft += el.getBoundingClientRect().left - pinned.right - 40;
	});
	const box = (await term.boundingBox())!;
	// The word sits in the line like plain text: no taller than the line around it.
	expect(box.height).toBeLessThan(32);
	const before = await card.boundingBox();
	await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height + 8);

	const popover = page.getByRole('dialog', { name: 'Poisoned' });
	await expect(popover).toBeVisible();
	await expect(popover.getByTestId('rulebook-definition')).toHaveText(POISONED);
	expect(fetched).toEqual([]);
	// The entry's own word is not marked: it would only open itself (Trevor, 2026-10-16).
	await expect(popover.getByRole('button', { name: 'poisoned: explain rules term' })).toHaveCount(
		0
	);
	await expect(popover.getByRole('button', { name: 'Open Glossary' })).toBeVisible();
	// An overlay: the card did not reflow.
	expect(await card.boundingBox()).toEqual(before);

	await popover.getByRole('button', { name: 'Close' }).tap();
	await expect(popover).toBeHidden();
});

test('with rules term underlines off the terms are plain text', async ({ page }) => {
	await page.goto('/character-analyzer');
	await openSettingsDialog(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Text', exact: true })
		.tap();
	const label = 'Underline rules terms with glossary definitions';
	const explain = settings.getByRole('checkbox', { name: label, includeHidden: true });
	await expect(explain).toBeChecked();
	await settings.getByText(label, { exact: true }).tap();
	await expect(explain).not.toBeChecked();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();

	const card = await poisonerCard(page);
	await expect(card).toContainText('they are poisoned tonight');
	await expect(card.locator('.glossary-term')).toHaveCount(0);
});

test('terms in the character dialog open above it', async ({ page }) => {
	await page.goto('/spikes/day');
	await page.getByRole('combobox', { name: 'Sample game' }).tap();
	await page.getByRole('option', { name: 'Trouble Brewing', exact: true }).tap();
	await page
		.locator('li[data-character="slayer"]')
		// The character's ring opens its details, as on the script (Trevor, 2026-10-28).
		.getByRole('button', { name: 'About the Slayer' })
		.tap();
	const dialog = page.getByRole('dialog', { name: 'Slayer' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'once per game: explain rules term' }).tap();
	const popover = page.getByRole('dialog', { name: 'Once per game' });
	await expect(popover).toBeVisible();
	await expect(popover.getByRole('button', { name: 'Open Glossary' })).toBeVisible();
	// Still usable above the modal dialog: closing it leaves the dialog open.
	await popover.getByRole('button', { name: 'Close' }).tap();
	await expect(popover).toBeHidden();
	await expect(dialog).toBeVisible();
});

test('a rules term in a definition opens its own entry in place, with Back', async ({ page }) => {
	const card = await poisonerCard(page);
	await card.getByRole('button', { name: 'poisoned: explain rules term' }).tap();
	const popover = page.getByRole('dialog', { name: 'Poisoned' });
	await popover
		.getByTestId('rulebook-definition')
		.getByRole('button', { name: 'Storyteller: explain rules term' })
		.tap();
	const storyteller = page.getByRole('dialog', { name: 'Storyteller' });
	await expect(storyteller.getByTestId('rulebook-definition')).toHaveText(STORYTELLER);
	await storyteller.getByRole('button', { name: 'Back to Poisoned' }).tap();
	await expect(page.getByRole('dialog', { name: 'Poisoned' })).toBeVisible();
});

test('Open Glossary shows every entry beside the tapped one, searchable', async ({
	page
}, testInfo) => {
	const card = await poisonerCard(page);
	await card.getByRole('button', { name: 'poisoned: explain rules term' }).tap();
	await page
		.getByRole('dialog', { name: 'Poisoned' })
		.getByRole('button', { name: 'Open Glossary' })
		.tap();
	const glossary = page.getByRole('dialog', { name: 'Glossary' });
	const entry = glossary.getByTestId('glossary-entry');
	// Opens on the entry that was tapped.
	await expect(entry.getByRole('heading', { name: 'Poisoned' })).toBeVisible();
	await expect(entry.getByTestId('rulebook-definition')).toHaveText(POISONED);
	// The rulebook is the app's own: no link out to another site.
	await expect(glossary.getByRole('link')).toHaveCount(0);

	// A rules term in the entry opens its popup over the dialog, which stays on its entry.
	await entry.getByRole('button', { name: 'Storyteller: explain rules term' }).tap();
	const storyteller = page.getByRole('dialog', { name: 'Storyteller' });
	await expect(storyteller.getByTestId('rulebook-definition')).toHaveText(STORYTELLER);
	await expect(entry.getByRole('heading', { name: 'Poisoned' })).toBeVisible();
	await storyteller.getByRole('button', { name: 'Close' }).tap();
	await expect(storyteller).toBeHidden();

	const phone = testInfo.project.name === 'phone';
	const list = glossary.getByRole('navigation', { name: 'Glossary entries' });
	// The entries, not the search field's Clear.
	const entries = list.getByRole('button', { name: /^(?!Clear$)/ });
	if (phone) {
		// On a phone the entry covers the list; Back shows the list.
		await expect(list).toBeHidden();
		await glossary.getByRole('button', { name: 'Glossary', exact: true }).tap();
	}
	await expect(list).toBeVisible();
	// Every entry, alphabetical.
	const names = await entries.allTextContents();
	expect(names.length).toBeGreaterThan(50);
	expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
	await list.getByRole('searchbox', { name: 'Search the Glossary' }).fill('aliv');
	await expect(entries).toHaveText(['Alive', 'Alive neighbours']);
	await list.getByRole('button', { name: 'Alive', exact: true }).tap();
	await expect(entry.getByTestId('rulebook-definition')).toContainText(
		'A player who has not died.'
	);
	if (phone) await expect(list).toBeHidden();
	else
		await expect(list.getByRole('button', { name: 'Alive', exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);

	// Rules terms in an entry are marked as anywhere else, except the entry's own.
	await expect(entry.getByRole('button', { name: 'alive: explain rules term' })).toHaveCount(0);
	await entry.getByRole('button', { name: 'vote: explain rules term' }).tap();
	await expect(
		page.getByRole('dialog', { name: 'Vote' }).getByTestId('rulebook-definition')
	).toContainText('Raising a hand for the nominated player');
	await expect(entry.getByRole('heading', { name: 'Alive' })).toBeVisible();
});

test('the Glossary keeps its text and boxes clear of the scrollbar', async ({ page }, testInfo) => {
	// The rulebook has enough entries that the list scrolls.
	const card = await poisonerCard(page);
	await card.getByRole('button', { name: 'poisoned: explain rules term' }).tap();
	await page
		.getByRole('dialog', { name: 'Poisoned' })
		.getByRole('button', { name: 'Open Glossary' })
		.tap();
	const glossary = page.getByRole('dialog', { name: 'Glossary' });
	const entry = glossary.getByTestId('glossary-entry');
	await expect(entry.getByRole('heading', { name: 'Poisoned' })).toBeVisible();

	/** Space between the element's right edge and the inside right edge of what scrolls it. */
	const room = (selector: string) =>
		glossary
			.locator(selector)
			.first()
			.evaluate((el) => {
				let scroller = el.parentElement!;
				while (!['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY))
					scroller = scroller.parentElement!;
				const box = scroller.getBoundingClientRect();
				// clientWidth leaves out a scrollbar that takes room; a phone's is drawn over the content.
				return (
					box.left + scroller.clientLeft + scroller.clientWidth - el.getBoundingClientRect().right
				);
			});
	// The entry's text (a scrollbar on a phone is drawn about this wide over the content).
	expect(await room('[data-testid="rulebook-definition"]')).toBeGreaterThanOrEqual(6);

	if (testInfo.project.name === 'phone')
		await glossary.getByRole('button', { name: 'Glossary', exact: true }).tap();
	const list = glossary.getByRole('navigation', { name: 'Glossary entries' });
	await expect(list).toBeVisible();
	// The search box and the entries' boxes.
	expect(await room('nav input')).toBeGreaterThanOrEqual(6);
	expect(await room('nav li button')).toBeGreaterThanOrEqual(6);
});

test('the Glossary links the current script’s almanac when it has one', async ({ page }) => {
	// Trevor, backlog P1: an almanac link in the Glossary, from the script's own `_meta`.
	const openGlossary = async () => {
		const card = await poisonerCard(page);
		await card.getByRole('button', { name: 'poisoned: explain rules term' }).tap();
		await page
			.getByRole('dialog', { name: 'Poisoned' })
			.getByRole('button', { name: 'Open Glossary' })
			.tap();
		return page.getByRole('dialog', { name: 'Glossary' });
	};
	// Without one, the button is there but unusable, so the header never moves.
	let glossary = await openGlossary();
	await expect(glossary.getByRole('button', { name: 'Open the script’s almanac' })).toBeDisabled();

	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'almanac.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				{ id: '_meta', name: 'Almanac Test', almanac: 'https://example.com/almanac-test' },
				'washerwoman',
				'imp'
			])
		)
	});
	await expect(
		page
			.getByRole('dialog', { name: 'Almanac Test' })
			.or(page.getByRole('region', { name: 'Almanac Test' }))
	).toBeVisible();
	glossary = await openGlossary();
	await expect(glossary.getByRole('link', { name: 'Open the script’s almanac' })).toHaveAttribute(
		'href',
		'https://example.com/almanac-test'
	);
});
