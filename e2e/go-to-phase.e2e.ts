import { expect, test, type Page } from '@playwright/test';
import { firstNight, seat, seatSheet } from './first-night.ts';
import { nightChecklist } from './night-step.ts';
import { closePane, openPane, type PaneTab } from './players.ts';

// To any night or day from the pane's Day and Night views (Trevor, 2026-12-22, "A: Drop-down on
// Day and Night": "Go forward or back. Going back, a switch chooses between putting the board
// back as it was and keeping deaths and reminders as they are").

const phase = (page: Page) => page.getByTestId('phase-select').filter({ visible: true });

async function goTo(page: Page, from: PaneTab, to: string, putBack?: boolean) {
	await openPane(page, from);
	await phase(page).tap();
	await page.getByRole('option', { name: to, exact: true }).tap();
	const ask = page.getByRole('alertdialog', { name: `Go to ${to}?` });
	const board = ask.getByRole('checkbox', { name: 'Put the board back as it was' });
	if (putBack === undefined) await expect(board).toBeDisabled();
	else {
		await expect(board).toBeChecked();
		if (!putBack) await ask.getByText('Put the board back as it was').tap();
		await expect(board).toBeChecked({ checked: putBack });
	}
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ask).toBeHidden();
}

async function kill(page: Page, number: number) {
	await closePane(page);
	await seat(page, number).tap();
	await seatSheet(page).getByTestId('seat-status').tap();
	await page
		.getByRole('option', { name: /Demon|Imp/ })
		.first()
		.tap();
	await page.keyboard.press('Escape');
	await expect(seatSheet(page)).toBeHidden();
	await expect(seat(page, number)).toHaveAttribute('aria-label', /dead/i);
}

test('the day and night drop-down goes forward, the board as it is', async ({ page }) => {
	await firstNight(page);
	await expect(phase(page)).toContainText('Night 1');
	await kill(page, 2);
	await goTo(page, 'Night', 'Day 2');
	await openPane(page, 'Day');
	await expect(phase(page)).toContainText('Day 2');
	await closePane(page);
	await expect(seat(page, 2)).toHaveAttribute('aria-label', /dead/i);
});

test('it goes back with the board as it was, or as it is now', async ({ page }) => {
	await firstNight(page);
	await goTo(page, 'Night', 'Day 1');
	await kill(page, 3);
	await goTo(page, 'Day', 'Night 1', false);
	await expect(nightChecklist(page).or(seat(page, 3)).first()).toBeVisible();
	await closePane(page);
	await expect(seat(page, 3)).toHaveAttribute('aria-label', /dead/i);

	await goTo(page, 'Night', 'Day 1');
	await kill(page, 1);
	await goTo(page, 'Day', 'Night 1', true);
	await openPane(page, 'Night');
	await expect(nightChecklist(page)).toBeVisible();
	await expect(phase(page)).toContainText('Night 1');
	await closePane(page);
	// As it was when Night 1 last began: Seat 3 already dead, Seat 1 not yet.
	await expect(seat(page, 1)).not.toHaveAttribute('aria-label', /dead/i);
	await expect(seat(page, 3)).toHaveAttribute('aria-label', /dead/i);
});
