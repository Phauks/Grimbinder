import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { DISCORD_FAILED } from '#lib/core/protocol/groups/groups-protocol.ts';

/** Someone sent back from Discord without the bot added is told so, once. */
export function sayIfDiscordFailed(): void {
	if (location.hash !== DISCORD_FAILED) return;
	history.replaceState(history.state, '', location.pathname);
	toast(t('discord.failed'), t('discord.failed.text'));
}
