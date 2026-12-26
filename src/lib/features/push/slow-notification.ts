import { SLOW_NEWS, slowNewsPath, type SlowGamePushMessage } from '#lib/core/sync/slow-news.ts';
import { slow } from '#lib/i18n/messages/en/slow.ts';
import type { ShownPush } from './shown.ts';

/**
 * A slow game's news as a notification (plan M198), in the English messages' words; undefined for
 * news a newer build sends.
 */
export function slowNotification(message: SlowGamePushMessage): ShownPush | undefined {
	const { news, by } = message;
	if (!SLOW_NEWS.includes(news)) return undefined;
	const open = slowNewsPath(message);
	return {
		title:
			news === 'wrote' && by
				? slow['slow.push.wrote.by'].replace('{name}', () => by)
				: slow[`slow.push.${news}.title`],
		body: slow[`slow.push.${news}.body`],
		// One of each kind for a game: the next day's replaces the last day's.
		tag: `slow-game:${news}:${open}`,
		open
	};
}
