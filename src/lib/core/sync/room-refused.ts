/** Why the room turns a device away, or keeps its game off Public games. */

/** Why a game wasn't put in Public games. */
export type ListingRefusal = 'sign-in' | 'age' | 'suspended' | 'invalid' | 'storytellers';

/**
 * `too-old`: the app must update before it can use the room; the room itself is fine.
 * `removed`: the Storyteller removed this phone for the current game (plan J37), or removed
 * this Public Town display.
 * `sign-in`: the game is in Public games, which only signed-in people can join.
 * `age`: the game is in Public games and this account hasn't said it is 18 or over.
 * `now-public`: the room turned public while this phone was in it, and it isn't signed in to an
 * account that may be there; it keeps its place, and may come back once it is.
 * `rules`: the game in Public games has rules a newcomer must accept first (core/join-rules).
 * `slow`: a newcomer to a slow game wasn't told that its messages are kept.
 * `turned-away`: the Storyteller turned this phone away from the waiting room; it may ask again.
 * `waiting-room`: a new Public Town display can't join while the waiting room is on.
 * `recorded`: a newcomer to a listed room tagged Recorded or streamed hasn't agreed to it.
 * `spectators`: the room keeps out spectators, and a newcomer could only watch now
 * (room-spectators.ts).
 * `moved`: its person went on in our app, or back in their browser (room-move.ts).
 */
export type RefusedReason =
	| 'no-room'
	| 'not-host'
	| 'room-full'
	| 'too-old'
	| 'removed'
	| 'sign-in'
	| 'age'
	| 'suspended'
	| 'now-public'
	| 'rules'
	| 'recorded'
	| 'slow'
	| 'turned-away'
	| 'waiting-room'
	| 'spectators'
	| 'moved';
