import { t } from '#lib/i18n/locale.svelte.ts';
import type { GroupSummary } from '#lib/core/protocol/groups/groups-protocol.ts';

/**
 * Beside "Show in {group}": a game shown there is posted on Discord too, where people who aren't
 * in the group can join it (plan M179). Undefined for a group whose games aren't.
 */
export const discordNote = ({ discord }: GroupSummary): string | undefined =>
	discord?.channel && discord.open ? t('discord.alsoJoin') : undefined;
