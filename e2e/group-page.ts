import { expect, type Page } from '@playwright/test';

/** What a group's page shows down its side (features/groups/GroupColumn.svelte). */
export const groupPlace = (page: Page, name: string) =>
	page.getByTestId('group-place').filter({ hasText: name });

/** To the group's own list of places, which a phone shows in place of what is open. */
export async function toPlaces(page: Page): Promise<void> {
	const back = page.getByTestId('chat-back');
	await expect(back.or(page.getByTestId('group-place')).first()).toBeVisible();
	if (await back.isVisible()) await back.tap();
}

/** Opens one of a group's places: Games and polls, About and rules, or a channel. */
export async function openPlace(page: Page, name: string): Promise<void> {
	await toPlaces(page);
	await groupPlace(page, name).tap();
}
