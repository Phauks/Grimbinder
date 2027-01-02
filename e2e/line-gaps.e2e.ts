import { expect, test } from '@playwright/test';
import { demoRoom } from './demo-room.ts';
import { touchingLines } from './line-gaps.ts';
import { openPane } from './players.ts';

// Trevor (2027-01-02), of Where You Talk's first buttons: "Some spacing like this feels weird with
// the divider line". The room under a section's line is the book's (ui/layout/book.css), so no
// control first in a section, or after a row, may sit against the line above it.

test('no control in the pane touches the line above it', async ({ page }) => {
	test.slow();
	await demoRoom(page);
	const seen: string[] = [];
	for (const [tab, control] of [
		['Call', 'call-place'],
		['Players', 'add-storyteller'],
		['Session', 'pane-session']
	] as const) {
		const pane = await openPane(page, tab);
		await expect(pane.getByTestId(control)).toBeVisible();
		seen.push(...(await touchingLines(page)).map((words) => `${tab}: ${words}`));
	}
	expect(seen).toEqual([]);
});
