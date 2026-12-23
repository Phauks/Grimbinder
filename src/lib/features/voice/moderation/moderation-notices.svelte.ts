import { untrack } from 'svelte';
import type { SeatId } from '#lib/core/model/index.ts';
import type { TalkingNow } from '#lib/core/sync/nomination-talk.ts';
import type { ModerationView } from '#lib/core/sync/room-voice-moderation.ts';
import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

type Switch = 'muted' | 'cameraOff';

/** A seat's name, for who can talk in a nomination. */
type NameOf = (seatId: SeatId) => string | undefined;

/** What a player is told as the Storyteller flips a switch on them, either way. */
const NOTICES: Record<Switch, { on: () => string; off: () => string }> = {
	muted: { on: () => t('voice.notice.muted'), off: () => t('voice.notice.unmuted') },
	cameraOff: { on: () => t('voice.notice.cameraOff'), off: () => t('voice.notice.cameraOn') }
};

/** Who can talk in the nomination, told to someone who can't. */
function talkingNotice({ part, seats }: TalkingNow, nameOf: NameOf): string {
	const names = intl.list(seats.flatMap((id) => nameOf(id) ?? []));
	const named = part ? t(`nomination-vote.talk.part.${part}`) : '';
	if (!seats.length) return t('nomination-vote.talk.onlyHost', { part: named });
	return part
		? t('nomination-vote.talk.onlyIn', { part: named, names })
		: t('nomination-vote.talk.only', { names });
}

/**
 * What a nomination says to this player: who can talk whenever that changes without them, and
 * that they can be heard again.
 */
function quietNotices(before: ModerationView, now: ModerationView, nameOf: NameOf): string[] {
	if (!now.quiet || !now.talking) return before.quiet ? [t('voice.notice.quietOver')] : [];
	const same = before.quiet && JSON.stringify(before.talking) === JSON.stringify(now.talking);
	return same ? [] : [talkingNotice(now.talking, nameOf)];
}

/** The notices between two of a player's views: none on the first view, nor on the Storyteller's. */
export function moderationNotices(
	before: ModerationView | undefined,
	now: ModerationView,
	nameOf: NameOf = () => ''
): string[] {
	if (!before || now.all) return [];
	const flipped = (Object.keys(NOTICES) as Switch[])
		.filter((key) => !!before[key] !== !!now[key])
		.map((key) => (now[key] ? NOTICES[key].on() : NOTICES[key].off()));
	return [...flipped, ...quietNotices(before, now, nameOf)];
}

/**
 * Tells a player, in a toast, when the Storyteller mutes them or turns their camera off, and
 * when that is undone (Trevor, 2026-12-17: moderation mockups OK'd). Taken out of the call is
 * said where the call was (CallRemovedState). In a nomination it says who can talk, by the names
 * of `nameOf`. Call once, from a component's setup.
 */
export function watchModeration(call: () => VoiceCall | undefined, nameOf?: NameOf): void {
	let before: ModerationView | undefined;
	let watched: VoiceCall | undefined;
	$effect(() => {
		const current = call();
		const now = current?.moderation;
		if (current !== watched) {
			// A new call (another room) starts fresh: what it held already isn't news.
			watched = current;
			before = undefined;
		}
		if (!now) return;
		for (const notice of untrack(() => moderationNotices(before, now, nameOf))) toast(notice);
		before = now;
	});
}
