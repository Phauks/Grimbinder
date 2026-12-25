/**
 * The items a list has brought already, by id, so an item's page opened from one shows its name
 * and facts at once and waits only for the rest (Trevor, 2026-12-25). Only those everyone may
 * see: anyone else's page says what it is once the server has checked who asks.
 */
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';

const known = new Map<string, WorkshopItem>();

/** Keeps what the server just sent, and hands it back. */
export function rememberItems<T extends readonly WorkshopItem[]>(items: T): T {
	for (const item of items) {
		if (item.access === 'everyone') known.set(item.id, item);
		else known.delete(item.id);
	}
	return items;
}

/** An item that was taken down, or that this person may no longer see. */
export const forgetItem = (id: string) => void known.delete(id);

export const knownItem = (id: string): WorkshopItem | undefined => known.get(id);
