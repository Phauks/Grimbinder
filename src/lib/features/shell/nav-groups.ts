import { DISCORD_BOT_OPEN } from '#lib/core/discord/open.ts';
import { FORUM_OPEN } from '#lib/core/forum/forum.ts';
import { PLANS_OPEN } from '#lib/core/payments/plans.ts';
import { SUPPORT_OPEN } from '#lib/core/payments/support.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { menuGroups, type NavSection } from './nav.ts';

/**
 * The menu's sections as this account sees them: the menu's own list, and the section a page's
 * bar names (PageBar). Admin, or Moderate, shows before the account's second step is entered
 * too: its pages then ask for it.
 */
export function navGroups(): NavSection[][] {
	return menuGroups(account.adminAccount ? 'admin' : account.moderator && 'moderator', {
		plans: PLANS_OPEN,
		support: SUPPORT_OPEN,
		forum: FORUM_OPEN,
		discord: DISCORD_BOT_OPEN
	});
}
