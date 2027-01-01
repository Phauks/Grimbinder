import type { SeatId } from '#lib/core/model/index.ts';
import type { PlayerName } from '#lib/core/data/index.ts';
import type { FollowSeen, PlayerView } from '#lib/core/sync/room.ts';
import type { FollowedNotes } from '#lib/core/sync/follow-notes.ts';
import type { TitledNote } from '#lib/ui/notes/note.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * A follower's view of the game (plan M235, core/sync/room-follow.ts): what the player they
 * follow sees takes the place of their own, so every part of the screen shows that player's.
 * What a spectator does of their own waits until they stop. Any other view is left as it is.
 */
export function asFollowed(view: PlayerView): PlayerView {
	const { following } = view;
	if (!following) return view;
	const { role, roleUntil, nightInfo, nominationVote, stats, messages } = following;
	return {
		...view,
		role,
		roleUntil,
		nightInfo,
		nominationVote,
		stats,
		messages,
		inbox: undefined,
		nominate: undefined,
		guesses: undefined
	};
}

/** The seat this device's screen is seen from: its own, or the followed player's. */
export function shownSeat(
	view: Pick<PlayerView, 'me' | 'following'> | undefined
): SeatId | undefined {
	return view?.following?.seatId ?? view?.me.seatId;
}

/** The followed player's notes on each seat, as their own grim shows them. */
export function notesOnSeats({ notes }: FollowedNotes): Record<string, TitledNote[]> {
	const on: Record<string, TitledNote[]> = {};
	for (const { id, title, text, seatId } of notes)
		if (seatId) (on[seatId] ??= []).push({ noteId: id, title, text, hidden: false });
	return on;
}

/** The followed player's name, as their seat says it; none while this device follows nobody. */
export function followedName(
	view: Pick<PlayerView, 'public' | 'following'> | undefined
): PlayerName | undefined {
	const { following } = view ?? {};
	if (!following) return undefined;
	const seat = view?.public?.seats.find((s) => s.seatId === following.seatId);
	return (
		seat?.playerName ??
		(following.name as PlayerName | undefined) ??
		t('common.seat', { number: seat?.seatNumber ?? '' })
	);
}

/** Who follows the player in this seat now, of everyone who followed someone in the game. */
export const followersIn = (
	follows: readonly FollowSeen[] | undefined,
	seatId: SeatId | undefined
): FollowSeen[] => follows?.filter((f) => !!seatId && f.seatId === seatId) ?? [];
