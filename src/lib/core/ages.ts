/**
 * How old someone must be for each part of the app, the one place that says so (Trevor,
 * 2026-12-22: "a consolidated space to identify age requirements"). Every screen and message
 * that names an age reads it here, and the Age requirements page (/ages) lists them. His picks,
 * the same day: 13 for an account and for calls, 18 for public games, being recorded and paying;
 * 2026-12-23: 18 to show your links to everyone, and your flags; 2026-12-25: 18 for the Helper;
 * 2026-12-27: 13 to talk in a group's voice channel, 18 for a camera there.
 */
export const AGES = {
	account: 13,
	/** Joining a room without an account. */
	guest: 13,
	/** Voice and video in a room, with or without an account. */
	call: 13,
	/** Talking in a group's voice channel, which any member of its chat can join. */
	'voice-channel': 13,
	/** A camera or shared screen there: a group's members may be strangers. */
	'channel-camera': 18,
	/** Listing or joining one: the others may be strangers. */
	'public-games': 18,
	/** Showing players' ratings of you to anyone. */
	'storyteller-rating': 18,
	/** Showing the links on a profile to everyone: they lead strangers to other accounts. */
	'profile-links': 18,
	/** Showing the flags on a profile to everyone: they can tell strangers something personal. */
	'profile-flags': 18,
	/** Showing your profile picture on the Credits page, which anyone can open. */
	'credits-picture': 18,
	/** A recording can be downloaded and shared. */
	recording: 18,
	/** Carrying a room's call on your own computer: every player can see its internet address. */
	'call-host': 18,
	/** Streaming a game, or being seen or heard on its stream: anyone can watch and keep it. */
	streaming: 18,
	/** Reading and writing in it: whoever is there may be a stranger. */
	forum: 18,
	/** Asking the general public how to rule, and answering them: both are strangers. */
	'public-rulings': 18,
	/** Reading what people reported (admin/moderator-protocol.ts). */
	moderator: 18,
	/** Asking the AI Helper: the makers of its models want extra safeguards for anyone younger. */
	helper: 18,
	/** Paying for a plan; anyone at the table may use what it brings. */
	pro: 18,
	/** Using a code its maker kept to adults (core/promo). */
	code: 18,
	/** Being shown a survey its maker kept to adults (core/surveys): who already said so. */
	survey: 18
} as const;

/** What an account's one yes to "Are you 18 or over?" covers. */
export type AdultFeature =
	| 'channel-camera'
	| 'public-games'
	| 'storyteller-rating'
	| 'profile-links'
	| 'profile-flags'
	| 'credits-picture'
	| 'recording'
	| 'streaming'
	| 'call-host'
	| 'forum'
	| 'public-rulings'
	| 'moderator'
	| 'helper'
	| 'pro'
	| 'code';

/** The age that yes is about. */
export const ADULT_AGE = 18;
