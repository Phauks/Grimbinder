import { expect, test, type Page } from '@playwright/test';

// The tour of a first game (plan M223; Trevor, 2026-12-31, picked "A: A card on Home"): four steps
// of the real app, a gold ring round what each is about, ending on Create Room.

/** The demo games are built, then the app opens a second time in its frame (features-page.e2e.ts). */
const DEMO_LOAD = 15_000;
const frameOf = (page: Page) => page.getByTestId('tour-frame').locator('iframe').contentFrame();
const ring = (page: Page) => page.locator('[data-testid="feature-ring"][data-shown]');

test('the tour shows a game in four steps, then opens a room', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Take the tour' }).tap();
	const tour = page.getByRole('dialog', { name: 'Tour' });
	const at = (name: string) => tour.getByRole('button', { name });
	const next = tour.getByRole('button', { name: 'Next', exact: true });
	const back = tour.getByRole('button', { name: 'Back', exact: true });
	const frame = frameOf(page);

	// The Room, with made-up people in it and a code no real room has.
	await expect(at('1: Open a room')).toHaveAttribute('aria-current', 'step');
	await expect(back).toBeDisabled();
	await expect(frame.getByTestId('room-join')).toContainText('123 456', { timeout: DEMO_LOAD });
	await expect(frame.getByText('Eve', { exact: true }).first()).toBeVisible();
	await expect(ring(page)).toBeVisible();
	await expect(next).toBeInViewport({ ratio: 1 });

	await next.tap();
	await expect(at('2: Choose a game')).toHaveAttribute('aria-current', 'step');
	await expect(frame.getByTestId('home-games')).toBeVisible({ timeout: DEMO_LOAD });
	await expect(ring(page)).toBeVisible();
	// Home in the tour doesn't offer the tour.
	await expect(frame.getByTestId('tour-card')).toHaveCount(0);

	await next.tap();
	await expect(frame.getByTestId('pane-night')).toBeVisible({ timeout: DEMO_LOAD });
	await expect(ring(page)).toBeVisible();

	await next.tap();
	await expect(at('4: Talk, then vote')).toHaveAttribute('aria-current', 'step');
	await expect(frame.getByTestId('pane-votes')).toBeVisible({ timeout: DEMO_LOAD });
	await expect(ring(page)).toBeVisible();
	await back.tap();
	await expect(at('3: Play the night')).toHaveAttribute('aria-current', 'step');

	// Any step can be opened, and the last leads to a room of this device's own.
	await at('4: Talk, then vote').tap();
	await tour.getByRole('button', { name: 'Create Room' }).tap();
	await expect(page).toHaveURL(/\/room$/);
	await expect(tour).toHaveCount(0);
});

test('closed, the tour is still offered on Home, and always on the FAQ', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Take the tour' }).tap();
	const tour = page.getByRole('dialog', { name: 'Tour' });
	await expect(frameOf(page).getByTestId('room-join')).toBeVisible({ timeout: DEMO_LOAD });
	await tour.getByRole('button', { name: 'Close' }).tap();
	await expect(tour).toBeHidden();
	await page.reload();
	await expect(page.getByTestId('tour-card')).toBeVisible();
	await page.goto('/faq');
	await page.getByRole('button', { name: 'Take the tour' }).tap();
	await expect(tour).toBeVisible();
});
