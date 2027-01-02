import { expect, type Page } from '@playwright/test';

/**
 * The seats round a table with no grim (SeatRing): no token over another, and the ring as tall
 * and wide as a table, not squashed into a row: at least `span` px each way.
 */
export async function expectSeatsApart(
	page: Page,
	testid: string,
	count: number,
	span = 180
): Promise<void> {
	const discs = page.locator(`[data-testid^="${testid}-"] .disc`);
	await expect(discs).toHaveCount(count);
	const seats = await discs.evaluateAll((all) =>
		all.map((disc) => {
			const { x, y, width } = disc.getBoundingClientRect();
			return { x, y, size: width };
		})
	);
	for (const [i, a] of seats.entries())
		for (const b of seats.slice(i + 1))
			expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.size);
	for (const side of ['x', 'y'] as const) {
		const at = seats.map((seat) => seat[side]);
		expect(Math.max(...at) - Math.min(...at)).toBeGreaterThan(span);
	}
}
