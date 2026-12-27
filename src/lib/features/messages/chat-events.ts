/** What a chat says about its people coming and going, and its name, in words. */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** The words of a line that is an event; `names` are the usernames by account. */
export function eventWords(
	{ from, text, event }: ChatLine,
	you: string | undefined,
	names: Readonly<Record<string, string>>
): string {
	const called = (id: string) => names[id] ?? t('friends.noUsername');
	const name = from === you ? t('messages.event.you') : called(from);
	const others = event?.who?.filter((id) => id !== you).map(called) ?? [];
	const asksYou = !!you && !!event?.who?.includes(you);
	const who = intl.list(asksYou ? [...others, t('messages.event.withYou')] : others);
	switch (event?.kind) {
		case 'started':
			return t('messages.event.started', { name, names: who });
		case 'asked':
			return t(event.history ? 'messages.event.askedHistory' : 'messages.event.asked', {
				name,
				names: who
			});
		case 'joined':
			return t('messages.event.joined', { name });
		case 'left':
			return t('messages.event.left', { name });
		case 'named':
			return text
				? t('messages.event.named', { name, chat: text })
				: t('messages.event.unnamed', { name });
		default:
			return t('messages.later');
	}
}
