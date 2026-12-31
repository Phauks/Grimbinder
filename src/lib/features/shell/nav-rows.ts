import { ROADMAP } from '#lib/features/about/roadmap.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { newsWaiting } from '#lib/features/news/waiting.svelte.ts';
import { ACHIEVEMENTS_ITEM, NEWS_ITEM, ROADMAP_ITEM, type NavItem } from './nav.ts';

/**
 * Whether a place has a row in the menu: not while its page is still empty (Trevor, 2026-12-31).
 * The page opens at its address all the same, under its own section.
 */
export function hasRow({ id }: NavItem): boolean {
	switch (id) {
		case NEWS_ITEM.id:
			// An admin writes the first post there.
			return !!account.adminAccount || newsWaiting.any;
		case ROADMAP_ITEM.id:
			return ROADMAP.length > 0;
		case ACHIEVEMENTS_ITEM.id:
			return achievementSets.list.length > 0;
		default:
			return true;
	}
}
