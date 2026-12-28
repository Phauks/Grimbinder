import { expect, test, type Page } from '@playwright/test';
import moon from '../src/lib/core/nomination-clock/full-moon.fixture.json' with { type: 'json' };
import motions from '../src/lib/core/frames/motions.fixture.json' with { type: 'json' };

// Trevor, 2026-12-28: "previews in workshop, especially those that are animated, should allow for
// triggering those animations (eg, nomination clock)". The Library's pane draws the same previews
// as the Workshop's pages.

// Animations on: a laurel's Play is off without them.
test.use({ reducedMotion: 'no-preference', deviceScaleFactor: 1 });

/** Puts a file in the Library, which opens it with its preview. */
async function add(page: Page, file: { name: string }) {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'preview.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file))
	});
	return page
		.getByRole('dialog', { name: file.name })
		.or(page.getByRole('region', { name: file.name }));
}

test('Play runs a whole vote on a nomination clock’s preview', async ({ page }, info) => {
	test.slow();
	const opened = await add(page, moon);
	const preview = opened.getByTestId('clock-preview');
	const count = preview.getByTestId('vote-count');
	await expect(count).toContainText('3');

	await preview.getByRole('button', { name: 'Play a vote' }).tap();
	await expect(preview.getByTestId('vote-countdown')).toBeVisible();
	await expect(preview.getByRole('button', { name: 'Count the next player' })).toBeDisabled();
	await expect(preview.getByTestId('vote-clock-hand')).toBeVisible();
	await expect(preview.getByTestId('vote-outcome')).toBeVisible({ timeout: 20_000 });
	await expect(count).toContainText('4');
	await page.screenshot({ path: `test-results/clock-played-${info.project.name}.png` });

	// The result goes, and the preview is as it was.
	await expect(preview.getByTestId('vote-outcome')).toHaveCount(0, { timeout: 10_000 });
	await expect(count).toContainText('3');

	// Stop ends one part way.
	await preview.getByRole('button', { name: 'Play a vote' }).tap();
	await preview.getByRole('button', { name: 'Stop' }).tap();
	await expect(preview.getByTestId('vote-countdown')).toHaveCount(0);
	await expect(preview.getByRole('button', { name: 'Play a vote' })).toBeVisible();
});

test('Play it again draws a laurel motion’s preview from the start', async ({ page }, info) => {
	const motion = motions.find(({ id }) => id === 'rotate-cw') as (typeof motions)[number];
	const opened = await add(page, motion);
	const seat = opened.getByTestId('laurel-seat');
	await expect(seat.locator('.frame-drawing')).toBeVisible();
	await opened.getByRole('button', { name: 'Play it again' }).tap();
	await expect(seat.locator('.frame-layer[data-growing]')).toHaveCount(1);
	await page.screenshot({ path: `test-results/laurel-again-${info.project.name}.png` });
	await expect(seat.locator('.frame-layer[data-growing]')).toHaveCount(0);
});

test('a background with lightning and shooting stars has a button for each', async ({
	page
}, info) => {
	const opened = await add(page, {
		kind: 'background',
		format: 1,
		id: 'storm',
		name: 'Storm',
		scene: {
			kind: 'layers',
			layers: [
				{ kind: 'colour', name: 'Sky', params: { top: '#1c2a44', bottom: '#0a1020' } },
				{ kind: 'lightning', name: 'Lightning', params: { perMinute: 1 } },
				{ kind: 'meteors', name: 'Stars', params: { perMinute: 1 } }
			]
		}
	} as { name: string });
	const preview = opened.getByTestId('library-background-preview');
	await preview.getByRole('button', { name: 'Lightning' }).tap();
	await preview.getByRole('button', { name: 'Shooting star' }).tap();
	await page.screenshot({ path: `test-results/storm-${info.project.name}.png` });
});
