/**
 * Who and what a live stream of a game may show (plan M175, Trevor 2026-12-23: "Both, the
 * streamer chooses"; privacy conditions: /mnt/project-files/streaming/privacy-wording.md).
 * Whoever runs the room allows streaming; one person at a time then streams it through a page
 * of its own, opened by a private link; and each person says yes for their own voice and
 * camera. Who said yes is kept and asked as for a recording (record-rules.ts).
 */
import { chooseOwn, handOver, type OwnChoice, type OwnChoices } from '../record/record-rules.ts';
import {
	heardBy,
	STORYTELLER,
	TOWN,
	type MediaKind,
	type VoiceMember,
	type VoiceState
} from '../sync/room-voice.ts';
import { talkOf } from '../sync/room-voice-talk-state.ts';

/** The wording a yes to being streamed, or the streamer's own agreement, was given to. */
export const STREAM_WORDING = '2027-01-02';

/** How the page draws everyone: round the table, or in rows of faces. The streamer chooses. */
export const STREAM_LAYOUTS = ['table', 'rows'] as const;
export type StreamLayout = (typeof STREAM_LAYOUTS)[number];
export const isStreamLayout = (raw: unknown): raw is StreamLayout =>
	STREAM_LAYOUTS.includes(raw as StreamLayout);

/** Screens that may have one link open at once, so it can't broadcast from our own site. */
export const STREAM_SCREENS = 2;

/** The page a game is streamed through now. */
export interface StreamLink {
	/** Who streams it, by speaker id. */
	by: string;
	/** The link's secret, hashed: the room never keeps the link itself. */
	hash: string;
	at: number;
	layout: StreamLayout;
	/** The town it stays on, from 0, in a room with several; absent, the one its streamer is in. */
	town?: number;
}

/** The streamer agreed to the rules of streaming and said they are 18 or over. */
export interface StreamAgreement {
	speaker: string;
	at: number;
	wording: string;
}

export interface StreamState extends OwnChoices {
	/** Whoever runs the room allows this game to be streamed. */
	on: boolean;
	link?: StreamLink;
	/** Every agreement to stream this game, oldest first. */
	agreements: StreamAgreement[];
	/** The room's game all this is for; the next one starts afresh. */
	game?: string;
	/** That game is over: nothing of it is streamed any more. */
	over?: true;
}

export const newStreamState = (): StreamState => ({
	on: false,
	optedIn: [],
	cameras: [],
	consents: [],
	agreements: []
});

/** `state` with no link. A yes was to one person's stream, so it goes with it. */
function withoutLink(state: StreamState): StreamState {
	const next = { ...state, optedIn: [], cameras: [] };
	delete next.link;
	return next;
}

/** Whether this game may be streamed at all: allowed, and there is a game that isn't over. */
export const canStream = (state: StreamState): boolean =>
	state.on && state.game !== undefined && !state.over;

/** The room's switch. Off ends the stream at once. */
export function allowStreaming(state: StreamState, on: boolean): StreamState {
	if (state.on === on || (on && state.over)) return state;
	return on ? { ...state, on } : { ...withoutLink(state), on };
}

/** Agreements one game keeps: their first and the newest are enough to show what was agreed. */
const AGREEMENTS_KEPT = 20;

/**
 * `speaker` makes the stream's link, or a new one in place of their own, which stops the old.
 * Only with their agreement and only while nobody else streams. The same state when refused.
 */
export function startStream(
	state: StreamState,
	speaker: string,
	ask: { hash: string; agreed: boolean; adult: boolean; layout: StreamLayout },
	now: number
): StreamState {
	if (!canStream(state) || !ask.agreed || !ask.adult) return state;
	if (state.link && state.link.by !== speaker) return state;
	const kept = state.agreements
		.slice(0, 1)
		.concat(state.agreements.slice(1).slice(2 - AGREEMENTS_KEPT));
	return {
		...state,
		link: { by: speaker, hash: ask.hash, at: now, layout: ask.layout },
		agreements: [...kept, { speaker, at: now, wording: STREAM_WORDING }]
	};
}

/** Ends the stream: its streamer's to do, or the Storyteller's. */
export function endStream(state: StreamState, speaker: string): StreamState {
	if (!state.link || (speaker !== state.link.by && speaker !== STORYTELLER)) return state;
	return withoutLink(state);
}

/** The streamer changes how their page draws everyone. */
export function setStreamLayout(
	state: StreamState,
	speaker: string,
	layout: StreamLayout
): StreamState {
	if (state.link?.by !== speaker || state.link.layout === layout) return state;
	return { ...state, link: { ...state.link, layout } };
}

/** The streamer has their page stay on `town`, or go with them to whichever they are in. */
export function setStreamTown(
	state: StreamState,
	speaker: string,
	town: number | undefined
): StreamState {
	if (state.link?.by !== speaker || state.link.town === town) return state;
	const { town: _was, ...link } = state.link;
	void _was;
	return { ...state, link: { ...link, ...(town !== undefined && { town }) } };
}

/**
 * The stream as its page has it, with nobody's yes but that of those `here`: the people of the
 * town it shows, in a room with several.
 */
export const streamAmong = (
	state: StreamState,
	here: (speaker: string) => boolean
): StreamState => ({
	...state,
	optedIn: state.optedIn.filter(here),
	cameras: state.cameras.filter(here)
});

/** Someone's own yes or no to being streamed. A yes needs a stream to say it to; a no always lands. */
export function chooseStreamed(
	state: StreamState,
	speaker: string,
	choice: OwnChoice,
	now: number
): StreamState {
	const yes = choice.adult && (choice.voice || choice.camera);
	if (yes && !state.link) return state;
	return chooseOwn(state, speaker, choice, now, STREAM_WORDING);
}

/** Someone's place is another person's now, or they left the room: their yes and stream go. */
export function leaveStream(state: StreamState, speaker: string, now: number): StreamState {
	if (state.link?.by === speaker) return withoutLink(state);
	if (!state.optedIn.includes(speaker) && !state.cameras.includes(speaker)) return state;
	return chooseStreamed(state, speaker, { voice: false, camera: false, adult: false }, now);
}

/** What of the room a stream follows (room.ts RoomState). */
export interface StreamedRoom {
	gameId?: string;
	over: boolean;
	/** The Storyteller's device (`hostKeyHash`). */
	host?: string;
}

/**
 * Follows the room: another game starts with streaming off and nobody's yes, Game over or no
 * game ends the stream, and another Storyteller has agreed to nothing the last one did.
 */
export function followRoom(state: StreamState, room: StreamedRoom): StreamState {
	const { gameId, over, host } = room;
	let next = state;
	if (gameId !== next.game)
		next = {
			...newStreamState(),
			...(gameId && { game: gameId }),
			...(next.host && { host: next.host })
		};
	if (over && !next.over) next = { ...withoutLink(next), on: false, over: true };
	else if (!over && next.over) {
		next = { ...next };
		delete next.over;
	}
	if (!host) return next;
	const handed = next.host !== undefined && next.host !== host;
	if (handed && next.link?.by === STORYTELLER) next = withoutLink(next);
	return handOver(next, host);
}

/** The page's place in the call: like someone watching with no seat. */
const PAGE = 'stream';

/**
 * Whose voice (`audio`) or camera (`video`) the page gets now: those who said yes, by day, in
 * Town, and heard there by someone watching. Never at night or from a private talk, a room
 * apart or a word with the Storyteller.
 */
export function streamedSpeakers(
	state: StreamState,
	voice: VoiceState,
	members: readonly VoiceMember[],
	kind: MediaKind
): string[] {
	if (!canStream(state) || !state.link || voice.phase !== 'day') return [];
	const yes = kind === 'audio' ? state.optedIn : state.cameras;
	const open = yes.filter((speaker) => inTown(voice, speaker));
	// In a room with several towns, it listens in the one it shows.
	const place = voice.heardIn;
	const page = { memberId: PAGE, seated: false, ...(place !== undefined && { place }) };
	const listeners = [...members, page];
	return heardBy(voice, listeners, PAGE, open, kind);
}

/** In Town with everyone, and in no talk apart from them. */
function inTown(voice: VoiceState, speaker: string): boolean {
	if (voice.call?.length && (speaker === STORYTELLER || voice.call.includes(speaker))) return false;
	return !talkOf(voice, speaker) && (voice.at[speaker] ?? TOWN) === TOWN;
}

/** Whose name and picture the page may show: those who said yes to their voice or camera. */
export const namedOnStream = (state: StreamState): ReadonlySet<string> =>
	new Set(state.link ? [...state.optedIn, ...state.cameras] : []);
