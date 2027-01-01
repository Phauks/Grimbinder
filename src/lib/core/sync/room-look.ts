/**
 * A player's look in the room (plan R6): their avatar, frame and own picture, which the
 * Storyteller's device puts on their seat, and the words on their profile (pronouns, tag-line and details,
 * Trevor 2026-11-01, and the achievements they show, 2026-12-18). Purely decorative, so no approval, but a picture or drawn laurel the Storyteller took away
 * stays away for the game (room-pictures.ts).
 */
import { parseAvatarId } from '#lib/core/avatars/index.ts';
import { parseFrameId } from '#lib/core/frames/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import {
	parseProfileWords,
	sameAchievements,
	sameDetails,
	type ProfileWords
} from '#lib/core/profile/index.ts';
import { parseShownFlags, sameFlags } from '#lib/core/profile/flags.ts';
import { parseMarkAsked } from '#lib/core/profile/plan-mark.ts';
import { parseNameColour } from '#lib/core/profile/name-colour.ts';
import { isImageHash } from './room-images.ts';
import { mayShowFrame, mayShowPicture } from './room-pictures.ts';
import type { RoomMember, RoomState } from './room.ts';

type Look =
	| 'avatar'
	| 'frame'
	| 'picture'
	| 'flags'
	| 'nameColour'
	| 'showMark'
	| 'mark'
	| 'pronouns'
	| 'tagline'
	| 'details'
	| 'achievements';

export function lookOf(m: Pick<RoomMember, Look>): Pick<RoomMember, Look> {
	return {
		...(m.avatar === undefined ? {} : { avatar: m.avatar }),
		...(m.frame === undefined ? {} : { frame: m.frame }),
		...(m.picture === undefined ? {} : { picture: m.picture }),
		...(m.flags === undefined ? {} : { flags: m.flags }),
		...(m.nameColour === undefined ? {} : { nameColour: m.nameColour }),
		...(m.showMark === undefined ? {} : { showMark: m.showMark }),
		...(m.mark === undefined ? {} : { mark: m.mark }),
		...wordsOf(m)
	};
}

/**
 * The words on a member's profile, each left out when they wrote none. Never their flags, which
 * fewer people are sent (room-flags.ts).
 */
export function wordsOf(m: ProfileWords): ProfileWords {
	return {
		...(m.pronouns === undefined ? {} : { pronouns: m.pronouns }),
		...(m.tagline === undefined ? {} : { tagline: m.tagline }),
		...(m.details === undefined ? {} : { details: m.details }),
		...(m.achievements === undefined ? {} : { achievements: m.achievements })
	};
}

/** Each seated player's profile words, by seat, for every grim at the table. */
export function seatWords(members: readonly RoomMember[]): Partial<Record<SeatId, ProfileWords>> {
	const words: Partial<Record<SeatId, ProfileWords>> = {};
	for (const m of members) {
		const own = wordsOf(m);
		if (m.seatId && Object.keys(own).length) words[m.seatId] = own;
	}
	return words;
}

/** Keeps the name colour the Storyteller's device sent with the table, or takes theirs away. */
export function withStorytellerNameColour(room: RoomState, raw: unknown): RoomState {
	const { storytellerNameColour: _was, ...rest } = room;
	void _was;
	const colour = parseNameColour(raw);
	return colour ? { ...rest, storytellerNameColour: colour } : rest;
}

/**
 * A player's avatar, frame, picture, flags, name colour and profile words; unknown ones are dropped, as if none were
 * picked. The
 * picture must be the one this member uploaded (`uploaded`), and not taken away this game.
 */
export function setLook(
	room: RoomState,
	memberId: string,
	raw: {
		avatar?: unknown;
		frame?: unknown;
		picture?: unknown;
		flags?: unknown;
		nameColour?: unknown;
		showMark?: unknown;
		pronouns?: unknown;
		tagline?: unknown;
		details?: unknown;
		achievements?: unknown;
	},
	uploaded?: string
): RoomState {
	const member = room.members.find((m) => m.memberId === memberId);
	if (!member) return room;
	const avatar = parseAvatarId(raw.avatar);
	const frame = mayShowFrame(room, memberId, parseFrameId(raw.frame));
	const ok = isImageHash(raw.picture) && raw.picture === uploaded;
	const picture = ok && mayShowPicture(room, memberId) ? uploaded : undefined;
	const flags = parseShownFlags(raw.flags);
	const nameColour = parseNameColour(raw.nameColour);
	const showMark = parseMarkAsked(raw.showMark);
	const words = parseProfileWords(raw);
	const same =
		avatar === member.avatar &&
		frame === member.frame &&
		sameFlags(flags, member.flags) &&
		nameColour === member.nameColour &&
		showMark === member.showMark &&
		words.pronouns === member.pronouns &&
		words.tagline === member.tagline &&
		sameDetails(words.details, member.details) &&
		sameAchievements(words.achievements, member.achievements);
	if (same && picture === member.picture) return room;
	const {
		avatar: _a,
		frame: _f,
		picture: _p,
		flags: _g,
		nameColour: _c,
		showMark: _s,
		mark: known,
		pronouns: _n,
		tagline: _t,
		details: _d,
		achievements: _h,
		...rest
	} = member;
	void [_a, _f, _p, _g, _c, _s, _n, _t, _d, _h];
	// What the server said of them before stays until it is asked again; turned off, it goes at once.
	const mark = showMark ? known : undefined;
	const updated: RoomMember = {
		...rest,
		...lookOf({ avatar, frame, picture, flags, nameColour, showMark, mark, ...words })
	};
	return { ...room, members: room.members.map((m) => (m.memberId === memberId ? updated : m)) };
}
