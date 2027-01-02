/** What a room shows before anyone is let in: the preview a phone sees for a typed code. */
import type { Script } from '#lib/core/data/index.ts';
import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
import type { RoomState } from './room.ts';
import type { SlowTerms } from './slow-game.ts';

/**
 * What a phone sees of a room before it joins, from `GET /api/room/<code>` (Trevor,
 * 2026-10-19: type the code "and then it shows you what game you will be joining"). Only
 * what joining would show anyway: the script's name, author and logo, and the table's size.
 */
export interface RoomPreview {
	open: boolean;
	/** Once the Storyteller's device has sent the script. */
	script?: {
		name: string;
		author?: string;
		/** The author's `_meta.logo`, as given; the phone checks it before showing it. */
		logo?: string;
		/** No characters of its own. */
		official: boolean;
		/** The game it plays (`_meta.ruleset`), when it names one: its team names. */
		ruleset?: string;
	};
	/** The Storyteller's name, once published, when the game has one. */
	storyteller?: string;
	/** Seats at the table, once the Storyteller's device has published it. */
	seats?: number;
	/** Seats someone in the room sits in. */
	seated?: number;
	/** The phone that asked was removed from this room for the game (plan J37). */
	removed?: true;
	/** Whoever streams the game live (empty with no name), so a newcomer knows before joining. */
	streamedBy?: string;
	/**
	 * A game in Public games with rules (core/join-rules): its listed name and the rules a
	 * newcomer accepts before the room lets them in. A slow game says so, listed or not.
	 */
	joinRules?: JoinTerms;
}

/**
 * What a newcomer agrees to before a room lets them in: a listed one's rules, being recorded or
 * streamed when it says so (public-games.ts `asksRecordingConsent`), and what a slow game keeps;
 * at least one of them. `name` is empty for a room that isn't listed.
 */
export interface JoinTerms extends SlowTerms {
	name: string;
	rules?: JoinRules;
	recorded?: true;
}

export function roomPreview(
	room: RoomState | undefined,
	script?: Script,
	removed = false,
	joinRules?: RoomPreview['joinRules']
): RoomPreview {
	if (!room) return { open: false };
	const preview: RoomPreview = { open: true };
	if (removed) preview.removed = true;
	if (joinRules) preview.joinRules = joinRules;
	// A game with no script, whatever one before it in the room left: the open table has no name.
	if (room.party) preview.script = { name: room.party.file.name, official: false };
	else if (script && !room.lobby?.table) {
		const { name = '', author, logo, ruleset } = script.meta ?? {};
		preview.script = {
			name,
			...(author ? { author } : {}),
			...(typeof logo === 'string' && logo ? { logo } : {}),
			official: script.entries.every((e) => e.kind === 'official'),
			...(typeof ruleset === 'string' && ruleset ? { ruleset } : {})
		};
	}
	if (room.public) {
		if (room.public.storytellerName) preview.storyteller = room.public.storytellerName;
		preview.seats = room.public.seats.length;
		preview.seated = room.members.filter((m) => m.seatId).length;
	}
	return preview;
}
