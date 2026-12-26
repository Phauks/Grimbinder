import { expect, test } from '@playwright/test';
import { MINUTE, type StatusRecord } from '../src/lib/core/status/status.ts';
import { statusPage } from '../worker/status/page.ts';

// The public status page is a Worker of its own (worker/status/), which the test server doesn't
// run, so the page it draws is handed to the browser. What it says is tested beside it.

const now = Date.UTC(2026, 11, 26, 15);
const from = Date.UTC(2026, 11, 14, 20, 14);
const to = from + 42 * MINUTE;
const record: StatusRecord = {
	since: Date.UTC(2026, 7, 1),
	checkedAt: now,
	turning: {},
	problems: [{ from, to, down: [{ part: 'rooms', from, to }] }],
	maintenance: [],
	unknown: []
};

test("a day's bar opens what happened on it", async ({ page }) => {
	await page.route('https://status.example.com/', (route) =>
		route.fulfill({ contentType: 'text/html', body: statusPage(record, now, 'UTC', 'n') })
	);
	await page.goto('https://status.example.com/');
	const bars = page.getByRole('group', { name: /^Online games/ }).getByRole('button');
	await expect(bars).toHaveCount(90);
	const bad = bars.and(page.getByLabel('December 14: Down for 42 minutes'));
	await bad.tap();

	const day = page.getByRole('dialog', { name: 'Monday, December 14' });
	await expect(day).toContainText("8:14 PMOur checks couldn't reach online games.");
	await page.getByRole('button', { name: 'Day after' }).tap();
	const next = page.getByRole('dialog', { name: 'Tuesday, December 15' });
	await expect(next).toContainText('Nothing went wrong.');
	await next.getByRole('button', { name: 'Close' }).tap();
	await expect(next).toBeHidden();

	// By keyboard: back on the bar last shown, the arrows move along the days.
	await expect(bars.and(page.getByLabel(/^December 15:/))).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(bad).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(day).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(day).toBeHidden();
});
