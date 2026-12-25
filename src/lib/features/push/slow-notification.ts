import { BRAND } from '#lib/core/brand.ts';
import { SLOW_NEWS, slowNewsPath, type SlowGamePushMessage } from '#lib/core/sync/slow-news.ts';
import { slow } from '#lib/i18n/messages/en/slow.ts';

/**
 * A slow game's news as the service worker shows it (plan M198), in the English messages' words;
 * undefined for news a newer build sends.
 */
export function slowNotification(
	message: SlowGamePushMessage
): { title: string; options: NotificationOptions } | undefined {
	const { news, by } = message;
	if (!SLOW_NEWS.includes(news)) return undefined;
	const open = slowNewsPath(message);
	return {
		title:
			news === 'wrote' && by
				? slow['slow.push.wrote.by'].replace('{name}', () => by)
				: slow[`slow.push.${news}.title`],
		options: {
			body: slow[`slow.push.${news}.body`],
			// One of each kind for a game: the next day's replaces the last day's.
			tag: `slow-game:${news}:${open}`,
			icon: BRAND.icons.small,
			data: { open }
		}
	};
}
