/**
 * Online play's voice and video (spike, Trevor 2026-12-17: "make it so ppl can play online
 * now. Similar to the botc app which allows audio, video, and messaging"; "Allow separate
 * rooms ppl can travel to during the day"). Who hears and sees whom is decided here, by the
 * room, never by a phone: the Worker pulls each phone's audio and video from Cloudflare's
 * Realtime SFU for it (worker/room-voice.ts), so a phone can't listen in on a room it isn't in.
 *
 * By day everyone starts in Town and may go to one of the Storyteller's rooms to
 * talk privately; those in a room hear and see only each other. By night nobody hears anyone
 * except the Storyteller and the players the Storyteller has called; the Storyteller sees the
 * whole table, as at a real table. The Storyteller can call players by day too, for a private
 * word. Spectators (members with no seat) hear and see Town, a private talk they watch, or the
 * room the player they follow went to, if that player takes them along.
 */

import { COMMUNICATION, type SeenOutside } from '#lib/core/data/ruleset/parts/communication.ts';
import type { GameParts } from '#lib/core/data/ruleset/types.ts';
import {
	endTalks,
	outOfTalk,
	talkOf,
	talkSeenBy,
	type VoiceTalk
} from './room-voice-talk-state.ts';
import type { TalksView } from './room-voice-talks.ts';
import { inOtherTowns, voiceFor, type VoiceTowns } from './room-voice-towns.ts';

/** Town's room id: everyone is here unless they went somewhere else. */
export const TOWN = 'town';
/**
 * The Storyteller's speaker id; members go by their member id. Of several Storytellers (plan
 * M237) it is the first one's, and everyone's together where they share something, as a
 * player's private chat with them.
 */
export const STORYTELLER = 'storyteller';
/** The speaker id of another Storyteller of the room, by their id (room-storytellers.ts). */
export const coStoryteller = (id: string): string => `${STORYTELLER}:${id}`;
/** Whether `who` is a Storyteller who isn't the first. */
export const isCo = (who: string | undefined): boolean => !!who?.startsWith(`${STORYTELLER}:`);
/** Whether `who` is a Storyteller of the room, the first or another. */
export const isStoryteller = (who: string | undefined): boolean => who === STORYTELLER || isCo(who);
/** At most this many rooms besides Town. */
export const MAX_ROOMS = 12;
/** A room's name is cut to this length. */
export const MAX_ROOM_NAME = 40;

export type VoicePhase = 'day' | 'night';
/** How people may talk in this game: its communication part (Trevor, 2026-12-17: "available
 * methods of communication are decided by the game file"). */
export type Communication = GameParts['communication'];
/** What a room plays with until the Storyteller's app says what its game allows. */
export const DEFAULT_COMMUNICATION: Communication = COMMUNICATION.fallback!;
export type MediaKind = 'audio' | 'video';
/** What the Storyteller switches on and off apart: the call's voice, its video, and typed chat. */
export type CallPart = MediaKind | 'chat';

/** A room players can go to by day, made by the Storyteller. */
export interface VoiceRoom {
	id: string;
	name: string;
	/** At most this many people at once; none when absent. */
	cap?: number;
	/** Nobody may come in; those in it may leave. */
	locked?: true;
	/** Its background, by its file's SHA-256 in the room (room-background.ts); none without one. */
	look?: string;
}

/** The room's voice state, kept by the room. */
export interface VoiceState extends VoiceTowns {
	phase: VoicePhase;
	/** The rooms besides Town. */
	rooms: VoiceRoom[];
	/** Where each member is, by member id; absent means Town. */
	at: Record<string, string>;
	/** Members the Storyteller is talking with now, apart from everyone else. */
	call?: string[];
	/** By day the Storyteller hears and sees every room without being heard there. */
	storytellerListens?: true;
	/** Only the Storyteller moves people between rooms (Trevor, 2026-12-17: "control movement"). */
	movementLocked?: true;
	/** The Storyteller turned voice off: nobody hears anyone (Trevor, 2026-12-17: "a game can
	 * have one but not the other", such as charades). */
	noVoice?: true;
	/** The Storyteller turned video off: nobody sees anyone (an audio only game). */
	noVideo?: true;
	/**
	 * The Storyteller turned typed chat off (Trevor, 2026-12-17: "even if voice and video is on,
	 * having chat on is still a storyteller decision"); chat works with voice and video off too.
	 */
	noChat?: true;
	/** Whoever runs the room turned quick emoji off (Trevor, 2026-12-28): nobody sends one. */
	noReactions?: true;
	/** They turned quick emoji on, so they stay with voice and video off (room-reactions.ts). */
	reactions?: true;
	/**
	 * The room talks outside the app instead: voice and video are off here while it does. Chat stays
	 * the Storyteller's choice.
	 */
	external?: true;
	/** The external call's link, when it has one (call-link.ts): a button on every phone. */
	discord?: string;
	/** People may share a screen in the call (room-screens.ts); whoever runs the room says so. */
	screens?: true;
	/** Whose screen is shared now, one at a time. */
	screen?: string;
	/** Where they were when they began: it stops once they are anywhere else. Never sent to devices. */
	screenAt?: string;
	/** Private talks among players, by invitation (room-voice-talks.ts). */
	talks?: VoiceTalk[];
	/** Who isn't taken along to whom, by follower: one of the two blocked the other. */
	apart?: Record<string, string[]>;
	/**
	 * Who may go along into the room the player they follow is in: by follower, the people in it, none
	 * of whom blocked them or is blocked by them. Someone who isn't listed yet keeps them out of it.
	 */
	cleared?: Record<string, string[]>;
	/** The game's communication part, sent by the Storyteller's app; the default when absent. */
	communication?: Communication;
	/**
	 * The game's dead may not speak (its death part's `speak` is off, as in Werewolf): a dead
	 * player is heard, seen typing and read by the Storyteller only.
	 */
	deadSilent?: true;
	/**
	 * Seats whose players may not speak by day (a character's `keepsFrom`, as Ultimate Werewolf's
	 * Enchantress silences one), kept silent as the dead are above. Never sent to phones.
	 */
	silentSeats?: string[];
	/**
	 * The Storyteller and each person may message privately through the call: the waiting room's
	 * (room-waiting.ts), which has no Storyteller chat kept by the room.
	 */
	storytellerPrivate?: true;
}

/**
 * What a group's voice channel (voice-channel.ts) holds of someone in it, which no game's call
 * does. Set by the server alone.
 */
export interface ChannelStanding {
	/** They own the group, so they mute people and take them out, as a Storyteller does in a game. */
	runs?: true;
	/** Whom they never meet here, as one of the two blocked the other: listed on both. */
	avoids?: string[];
	/** Whose camera and screen they reported, which this device isn't sent any more. */
	hides?: string[];
	/** No camera or screen of theirs reaches anyone: under 18, or as many are on as may be. */
	voiceOnly?: true;
}

/** Someone in the room as voice needs them: seated players and spectators. */
export interface VoiceMember extends ChannelStanding {
	memberId: string;
	/** Has a seat in the current game; members with none are spectators. */
	seated: boolean;
	/** The seat's place clockwise round the table, from 0, when seated. */
	seat?: number;
	/** That seat's id, when seated. */
	seatId?: string;
	/** The seat shows as dead to the town. */
	dead?: true;
	/**
	 * Where the game itself has them (Two Cabins), or their town in a room with several
	 * (room-voice-towns.ts): they reach only people in the same place.
	 */
	place?: number;
	/** Follows this player, who takes them along into private talks (room-follow.ts). */
	along?: string;
	/** The same, into the rooms the player goes to. */
	alongRooms?: string;
}

/** Whether a game lets people talk aloud or see each other at any time: if not, it has no call. */
export function hasCall(rules: Communication): boolean {
	return [rules.day, rules.night].some((p) => p.voice !== 'off' || p.video !== 'off');
}

/** What the game in `voice` allows. */
export function communicationOf(voice: VoiceState): Communication {
	return voice.communication ?? DEFAULT_COMMUNICATION;
}

export function newVoiceState(): VoiceState {
	return { phase: 'day', rooms: [], at: {} };
}

/** Whether the room's call carries `kind` now. */
export function carries(voice: VoiceState, kind: MediaKind): boolean {
	return kind === 'audio' ? !voice.noVoice : !voice.noVideo;
}

/** Whether people may be heard or seen in the call now: its voice or its video is on. */
export function carriesPeople(voice: VoiceState | undefined): voice is VoiceState {
	return !!voice && (carries(voice, 'audio') || carries(voice, 'video'));
}

/**
 * Whether devices connect now: for voice, video, or a shared screen alone (Trevor, 2027-01-02:
 * "without having the webcam enabled or on"). Not when only chat or quick emoji are on.
 */
export function hasMedia(voice: VoiceState | undefined): voice is VoiceState {
	return !!voice && (voice.screens === true || carriesPeople(voice));
}

/** Whether typed chat is on now. */
export function chatOn(voice: VoiceState | undefined): boolean {
	return !!voice && !voice.noChat;
}

const FLAGS = { audio: 'noVoice', video: 'noVideo', chat: 'noChat' } as const;

/** A call with nothing on yet, for the one thing that is turned on first. */
export const nothingOn = (): VoiceState => ({
	...newVoiceState(),
	noVoice: true,
	noVideo: true,
	noChat: true
});

/** `voice` while anything of it is on, here or outside the app; `undefined` once nothing is. */
export function whileOn(voice: VoiceState): VoiceState | undefined {
	if (chatOn(voice) || voice.reactions || voice.external) return voice;
	return hasMedia(voice) ? voice : undefined;
}

/**
 * The room's online table after the Storyteller turns voice, video or chat (`part`) on or off,
 * or all of them with no `part`. It is on while any one is, or screen sharing or quick emoji are,
 * or the call is external; `undefined` is none. Voice or video back on brings the call back here.
 */
export function switchCall(
	voice: VoiceState | undefined,
	on: boolean,
	part?: CallPart
): VoiceState | undefined {
	if (!part) return on ? (voice ?? newVoiceState()) : undefined;
	const next: VoiceState = voice ? { ...voice } : nothingOn();
	if (on) {
		delete next[FLAGS[part]];
		if (part !== 'chat') {
			delete next.external;
			delete next.discord;
		}
	} else next[FLAGS[part]] = true;
	return whileOn(next);
}

/**
 * The room's call moves outside the app, with a `link` to it or none (Trevor, 2027-01-02: "adding a
 * link could be useful, but should not be necessary"). Chat stays as it is.
 */
export function callOutside(voice: VoiceState | undefined, link?: string): VoiceState {
	const next: VoiceState = { ...callInApp(voice), noVoice: true, noVideo: true, external: true };
	// Everyone was told that moving closes the video here. Screens can be turned on again after.
	if (!voice?.external) {
		delete next.screens;
		delete next.screen;
		delete next.screenAt;
	}
	return link ? { ...next, discord: link } : next;
}

/** The room's call comes back into the app. Chat stays as it is. */
export function callInApp(voice: VoiceState | undefined): VoiceState {
	const next: VoiceState = voice ? { ...voice } : { ...newVoiceState(), noChat: true };
	delete next.noVoice;
	delete next.noVideo;
	delete next.external;
	delete next.discord;
	return next;
}

/** Where `who` is: a room id, or Town. */
export function roomOf(voice: VoiceState, who: string): string {
	const id = voice.at[who];
	return id && voice.rooms.some((room) => room.id === id) ? id : TOWN;
}

/** Whether `room` holds as many players as it may. */
function isFull(voice: VoiceState, members: readonly VoiceMember[], room: VoiceRoom): boolean {
	const here = members.filter((m) => m.seated && roomOf(voice, m.memberId) === room.id);
	return room.cap !== undefined && here.length >= room.cap;
}

/**
 * The room that `who`, a follower, would be taken along into now, and the players in it: where the
 * player is who takes them along, by day, while that player talks with the room. None in Town.
 */
export function roomAlong(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): { id: string; people: string[] } | undefined {
	const player = memberOf(members, who)?.alongRooms;
	if (player === undefined || voice.phase !== 'day' || seatedOf(members, who)) return undefined;
	if (talkSeenBy(voice, who) || talkOf(voice, player) || inCall(voice, player)) return undefined;
	const id = roomOf(voice, player);
	const people = members
		.filter((member) => member.seated && roomOf(voice, member.memberId) === id)
		.map((member) => member.memberId);
	return id !== TOWN && people.includes(player) ? { id, people } : undefined;
}

/**
 * The place `who` hears: spectators stay in Town, unless the player they follow took them along,
 * and the Storyteller goes where they like.
 */
export function atOf(voice: VoiceState, members: readonly VoiceMember[], who: string): string {
	if (isStoryteller(who) || seatedOf(members, who)) return roomOf(voice, who);
	const along = roomAlong(voice, members, who);
	const cleared = voice.cleared?.[who];
	return along?.people.every((id) => cleared?.includes(id)) ? along.id : TOWN;
}

function inCall(voice: VoiceState, who: string): boolean {
	return voice.call?.includes(who) ?? false;
}

function seatedOf(members: readonly VoiceMember[], who: string): boolean {
	return members.find((member) => member.memberId === who)?.seated ?? false;
}

/**
 * Whether the game keeps `who` silent: a dead player (`deadSilent`), or by day one whose seat
 * may not speak (`silentSeats`).
 */
export function silenced(voice: VoiceState, members: readonly VoiceMember[], who: string): boolean {
	const member = members.find((m) => m.memberId === who);
	if (!member) return false;
	if (voice.deadSilent === true && member.dead) return true;
	const { seatId } = member;
	return (
		voice.phase === 'day' && seatId !== undefined && (voice.silentSeats?.includes(seatId) ?? false)
	);
}

const memberOf = (members: readonly VoiceMember[], who: string) =>
	members.find((member) => member.memberId === who);

/** Whether these two are kept from each other whatever happens: one of them blocked the other. */
export function avoids(members: readonly VoiceMember[], a: string, b: string): boolean {
	const listed = (one: string, other: string) => memberOf(members, one)?.avoids?.includes(other);
	return !!(listed(a, b) || listed(b, a));
}

/** Whether these two are kept out of each other's hearing: by the game's places, or a block. */
export function apart(members: readonly VoiceMember[], a: string, b: string): boolean {
	const [one, other] = [memberOf(members, a)?.place, memberOf(members, b)?.place];
	if (one !== undefined && other !== undefined && one !== other) return true;
	return avoids(members, a, b);
}

/** Whether a camera or screen of `speaker` never reaches `listener` in a voice channel. */
export function unseenHere(
	members: readonly VoiceMember[],
	listener: string,
	speaker: string
): boolean {
	return (
		memberOf(members, speaker)?.voiceOnly === true ||
		(memberOf(members, listener)?.hides?.includes(speaker) ?? false)
	);
}

function isMember(members: readonly VoiceMember[], who: string): boolean {
	return members.some((member) => member.memberId === who);
}

/** How a channel works now: with everyone in the same room, only in the Storyteller's call, or not at all. */
export type ChannelMode = Communication['day']['voice'];

/** How `channel` works in the current phase, as the game says. */
export function modeOf(voice: VoiceState, channel: 'voice' | 'video' | 'chat'): ChannelMode {
	return communicationOf(voice)[voice.phase][channel];
}

/**
 * Whether the game lets spectators send on `channel` in Town (Trevor, 2026-12-22), and not only
 * hear and watch. Typing there goes with talking; their own chat is `spectatorChat`.
 */
export function spectatorsMay(
	rules: Communication,
	channel: 'voice' | 'video' | 'chat' | MediaKind
): boolean {
	return channel === 'video' ? rules.spectatorVideo : rules.spectatorVoice;
}

/** What the game says of private talks in this phase; one that says nothing has none. */
export function talkRule(voice: VoiceState): SeenOutside | 'off' {
	const rules = communicationOf(voice);
	return (voice.phase === 'day' ? rules.talksDay : rules.talksNight) ?? 'off';
}

/** What people elsewhere see of those in one of the places besides Town. */
export const placesSeen = (rules: Communication): SeenOutside => rules.placesSeen ?? 'shown';

/** Whether people elsewhere see `who`, in a private talk or a place, on camera without sound. */
function seenOutside(voice: VoiceState, who: string): boolean {
	if (talkOf(voice, who)) return talkRule(voice) === 'video';
	return roomOf(voice, who) !== TOWN && placesSeen(communicationOf(voice)) === 'video';
}

/** What `who` may not send in this call: a spectator's voice or video the game leaves out. */
export function cantSend(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): MediaKind[] {
	if (isStoryteller(who)) return [];
	if (seatedOf(members, who)) return memberOf(members, who)?.voiceOnly ? ['video'] : [];
	const rules = communicationOf(voice);
	return (['audio', 'video'] as const).filter((kind) => !spectatorsMay(rules, kind));
}

/**
 * Whether `listener` gets what `speaker` says on `channel` in the current phase. Nobody gets
 * their own. The Storyteller's call comes first: those in it get only each other and the
 * Storyteller. Where the game limits a channel to that call nobody else gets anything, but the
 * Storyteller still sees every seat, as at a real table at night.
 */
export function reaches(
	whole: VoiceState,
	members: readonly VoiceMember[],
	listener: string,
	speaker: string,
	channel: 'voice' | 'video' | 'chat',
	fromOutside = false
): boolean {
	if (inOtherTowns(whole, members, listener, speaker)) return false;
	const voice = voiceFor(whole, members, listener);
	const mode = modeOf(voice, channel);
	if (listener === speaker || mode === 'off') return false;
	const st = isStoryteller;
	if (!st(listener) && !isMember(members, listener)) return false;
	if (!st(speaker) && !isMember(members, speaker)) return false;
	if (apart(members, listener, speaker)) return false;
	// A game whose dead may not speak: only the Storyteller still hears them.
	if (!st(listener) && silenced(voice, members, speaker)) return false;
	const watched = channel === 'video' && mode === 'call' && st(listener);
	if (watched && seatedOf(members, speaker)) return true;
	const listenerCalled = st(listener) || inCall(voice, listener);
	const speakerCalled = st(speaker) || inCall(voice, speaker);
	const callOpen = (voice.call?.length ?? 0) > 0;
	// The Storyteller's call: its people get only each other.
	if (callOpen && (listenerCalled || speakerCalled)) {
		return listenerCalled && speakerCalled;
	}
	// A private talk, by day or night: its people get only each other. No player listens in, nor
	// the Storyteller; a spectator who watches it gets its people alone, who are told so.
	// The game or the Storyteller may let everyone elsewhere see them, without sound: their
	// camera alone, never a shared screen or an emoji (`fromOutside`).
	const heard = talkSeenBy(voice, listener) ?? talkSeenBy(voice, speaker);
	if (heard?.people.includes(speaker) && heard === talkSeenBy(voice, listener)) return true;
	// Those who run the game together hear each other, by night too.
	if (mode === 'call') return !heard && st(listener) && st(speaker);
	if (fromOutside && channel === 'video' && seenOutside(voice, speaker)) return true;
	if (heard) return false;
	// Open. A spectator is heard in Town only, when the game allows; one taken along into a room is
	// heard by nobody.
	const listenerAt = atOf(voice, members, listener);
	const speakerAt = atOf(voice, members, speaker);
	const spectating = !st(speaker) && !seatedOf(members, speaker);
	if (spectating && (speakerAt !== TOWN || !spectatorsMay(communicationOf(voice), channel)))
		return false;
	if (listenerAt === speakerAt) return true;
	// The Storyteller may listen in to the rooms, unheard there (a room setting).
	return st(listener) && voice.storytellerListens === true;
}

/**
 * Whether `listener` receives `speaker`'s `kind` of media, as the game's voice and video work
 * in the current phase. With cameras limited to the call, the Storyteller still sees every seat.
 */
export function receives(
	voice: VoiceState,
	members: readonly VoiceMember[],
	listener: string,
	speaker: string,
	kind: MediaKind
): boolean {
	// The Storyteller's own switch comes first: voice or video turned off reaches nobody.
	if (!carries(voice, kind)) return false;
	if (kind === 'video' && unseenHere(members, listener, speaker)) return false;
	return reaches(voice, members, listener, speaker, kind === 'audio' ? 'voice' : 'video', true);
}

/** The speakers `listener` receives `kind` from, in `speakers`' order. */
export function heardBy(
	voice: VoiceState,
	members: readonly VoiceMember[],
	listener: string,
	speakers: readonly string[],
	kind: MediaKind
): string[] {
	return speakers.filter((speaker) => receives(voice, members, listener, speaker, kind));
}

/**
 * `who` goes to `roomId` (or Town). Players move themselves by day only, and not
 * into a locked or full room; the Storyteller may move anyone at any time, and goes in
 * themselves, seen by those there. Spectators stay in Town. Going anywhere leaves a private
 * talk. Unchanged when not allowed.
 */
export function moveTo(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string,
	roomId: string,
	byStoryteller = false
): VoiceState {
	if (!isStoryteller(who) && !seatedOf(members, who)) return voice;
	if (!byStoryteller && (voice.phase !== 'day' || voice.movementLocked)) return voice;
	if (roomOf(voice, who) === roomId) return outOfTalk(voice, who);
	const at = { ...voice.at };
	if (roomId === TOWN) {
		delete at[who];
		return { ...outOfTalk(voice, who), at };
	}
	const room = voice.rooms.find((p) => p.id === roomId);
	if (!room) return voice;
	if (!byStoryteller) {
		if (room.locked || isFull(voice, members, room)) return voice;
	}
	at[who] = roomId;
	return { ...outOfTalk(voice, who), at };
}

/**
 * The Storyteller calls everyone back to Town (Trevor, 2026-12-17: "Storytellers can force all
 * players back to town"). The rooms stay open; private talks end.
 */
export function allToTown(voice: VoiceState): VoiceState {
	const next = endTalks(voice);
	return Object.keys(next.at).length ? { ...next, at: {} } : next;
}

/** `voice` with those `gone` says are in no place any more: a Storyteller who left. */
export function outOfPlaces(voice: VoiceState, gone: (who: string) => boolean): VoiceState {
	const kept = Object.entries(voice.at).filter(([who]) => !gone(who));
	return kept.length === Object.keys(voice.at).length
		? voice
		: { ...voice, at: Object.fromEntries(kept) };
}

/** The Storyteller lets players move themselves, or moves them only itself. */
export function setMovementLocked(voice: VoiceState, locked: boolean): VoiceState {
	if ((voice.movementLocked ?? false) === locked) return voice;
	const next = { ...voice };
	if (locked) next.movementLocked = true;
	else delete next.movementLocked;
	return next;
}

/** A room's name, trimmed and cut to length; `null` when empty. */
export function cleanRoomName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	// Control characters are dropped.
	// eslint-disable-next-line no-control-regex
	const bare = raw.replace(/[\u0000-\u001f\u007f]/g, '');
	const name = bare.trim().slice(0, MAX_ROOM_NAME).trim();
	return name || null;
}

/** The Storyteller opens a room named `name` with id `id` (made by the room). */
export function openRoom(
	voice: VoiceState,
	id: string,
	name: unknown,
	cap?: unknown,
	look?: string
): VoiceState {
	const clean = cleanRoomName(name);
	if (!clean || id === TOWN || voice.rooms.length >= MAX_ROOMS) return voice;
	if (voice.rooms.some((room) => room.id === id)) return voice;
	const room: VoiceRoom = { id, name: clean };
	if (typeof cap === 'number' && Number.isInteger(cap) && cap >= 2) room.cap = cap;
	if (look) room.look = look;
	return { ...voice, rooms: [...voice.rooms, room] };
}

/**
 * The Storyteller sets how many rooms there are besides Town (Trevor, 2026-12-17: "Storytellers
 * can delineate how many rooms"), at most MAX_ROOMS. The first rooms stay; extra ones close and
 * their people go back to Town; new ones get `nameOf(n)`, n counting from 1 past the last kept.
 */
export function setRoomCount(
	voice: VoiceState,
	count: number,
	newId: () => string,
	nameOf: (n: number) => string
): VoiceState {
	if (!Number.isInteger(count)) return voice;
	const want = Math.max(0, Math.min(MAX_ROOMS, count));
	if (want === voice.rooms.length) return voice;
	if (want < voice.rooms.length) {
		const kept = voice.rooms.slice(0, want);
		const ids = new Set(kept.map((room) => room.id));
		const at = Object.fromEntries(Object.entries(voice.at).filter(([, room]) => ids.has(room)));
		return { ...voice, rooms: kept, at };
	}
	const rooms = [...voice.rooms];
	while (rooms.length < want) {
		const id = newId();
		if (id === TOWN || rooms.some((room) => room.id === id)) return voice;
		rooms.push({ id, name: cleanRoomName(nameOf(rooms.length + 1)) ?? id });
	}
	return { ...voice, rooms };
}

/**
 * The Storyteller sets how many people a room holds (Trevor, 2026-12-17: "if rooms have a
 * capacity"), at least 2; `undefined` lets anyone in. Those already in it stay.
 */
export function setRoomCap(voice: VoiceState, id: string, cap: number | undefined): VoiceState {
	if (cap !== undefined && (!Number.isInteger(cap) || cap < 2)) return voice;
	if (!voice.rooms.some((room) => room.id === id)) return voice;
	const rooms = voice.rooms.map((room) => {
		if (room.id !== id) return room;
		const next = { ...room };
		if (cap === undefined) delete next.cap;
		else next.cap = cap;
		return next;
	});
	return { ...voice, rooms };
}

/** The Storyteller renames a room. */
export function renameRoom(voice: VoiceState, id: string, name: unknown): VoiceState {
	const clean = cleanRoomName(name);
	if (!clean || !voice.rooms.some((room) => room.id === id && room.name !== clean)) return voice;
	return {
		...voice,
		rooms: voice.rooms.map((room) => (room.id === id ? { ...room, name: clean } : room))
	};
}

/** The Storyteller gives a room its background, by its hash; `undefined` takes it away. */
export function setRoomLook(voice: VoiceState, id: string, look: string | undefined): VoiceState {
	if (!voice.rooms.some((room) => room.id === id && room.look !== look)) return voice;
	const rooms = voice.rooms.map((room) => {
		if (room.id !== id) return room;
		const next = { ...room };
		if (look) next.look = look;
		else delete next.look;
		return next;
	});
	return { ...voice, rooms };
}

/** The Storyteller closes a room; everyone in it goes back to Town. */
export function closeRoom(voice: VoiceState, id: string): VoiceState {
	if (!voice.rooms.some((room) => room.id === id)) return voice;
	const at = Object.fromEntries(Object.entries(voice.at).filter(([, room]) => room !== id));
	return { ...voice, rooms: voice.rooms.filter((room) => room.id !== id), at };
}

/** The Storyteller locks or unlocks a room. */
export function lockRoom(voice: VoiceState, id: string, locked: boolean): VoiceState {
	const rooms = voice.rooms.map((room) => {
		if (room.id !== id) return room;
		const next = { ...room };
		if (locked) next.locked = true;
		else delete next.locked;
		return next;
	});
	return { ...voice, rooms };
}

/**
 * Day or night. Nightfall sends everyone back to Town and ends the Storyteller's
 * call, as everyone closes their eyes at the table. Private talks end either way.
 */
export function setPhase(voice: VoiceState, phase: VoicePhase): VoiceState {
	if (voice.phase === phase) return voice;
	const next = endTalks(voice);
	if (phase === 'night') return { ...next, phase, at: {}, call: undefined };
	return { ...next, phase };
}

/** The Storyteller talks with `memberIds` apart from everyone (seated members only); empty ends it. */
export function setCall(
	voice: VoiceState,
	members: readonly VoiceMember[],
	memberIds: readonly string[]
): VoiceState {
	const call = [...new Set(memberIds)].filter((id) => seatedOf(members, id));
	return { ...voice, call: call.length ? call : undefined };
}

/** What a member is told of the voice room. */
export interface VoiceView {
	phase: VoicePhase;
	rooms: VoiceRoom[];
	/** Who is in each room besides Town, by room id, as the table could see. */
	people: Record<string, string[]>;
	/** Where this member is: Town, a room, or the private talk they are in or watch. */
	here: string;
	/** Who the Storyteller is talking with: shown by day only, never at night (eyes are closed). */
	call?: string[];
	/** This member is talking with the Storyteller. */
	called?: true;
	/** The spectators taken along into each room, who hear it, by room id. */
	along?: Record<string, string[]>;
	/**
	 * Who is in the other places is kept from this member, who knows only which are `full`, and that
	 * there may be `followers` in them.
	 */
	unseen?: { full: string[]; followers?: true };
	/** Players can't move themselves now; the Storyteller moves them. */
	movementLocked?: true;
	/** How people may talk in this game. */
	communication: Communication;
	/** The private talks, as this member may know them (room-voice-talks.ts). */
	talks?: TalksView;
}

/**
 * The voice room as `viewer` may know it. By day the table sees who goes where, as people
 * see who walks off together, unless the game or the Storyteller hides the places: a player
 * then knows only who is with them. At night a player knows only whether they are called.
 */
export function voiceView(
	voice: VoiceState,
	members: readonly VoiceMember[],
	viewer: string
): VoiceView {
	const people: Record<string, string[]> = {};
	const seated = members.filter((member) => member.seated).map((member) => member.memberId);
	const storytellers = Object.keys(voice.at).filter(isStoryteller);
	for (const who of voice.phase === 'night' ? [] : [...storytellers, ...seated]) {
		const at = roomOf(voice, who);
		if (at !== TOWN) (people[at] ??= []).push(who);
	}
	const along: Record<string, string[]> = {};
	for (const { memberId } of members.filter((member) => member.alongRooms !== undefined)) {
		const at = atOf(voice, members, memberId);
		if (at !== TOWN) (along[at] ??= []).push(memberId);
	}
	const unseen =
		placesSeen(communicationOf(voice)) === 'hidden' && seated.includes(viewer)
			? {
					full: voice.rooms.filter((room) => isFull(voice, members, room)).map(({ id }) => id),
					...(members.some((m) => m.alongRooms !== undefined) && { followers: true as const })
				}
			: undefined;
	const own = atOf(voice, members, viewer);
	const told = <T>(all: Record<string, T>): Record<string, T> =>
		!unseen ? all : all[own] ? { [own]: all[own] } : {};
	const heard = told(along);
	const view: VoiceView = {
		phase: voice.phase,
		rooms: voice.rooms,
		people: told(people),
		...(Object.keys(heard).length && { along: heard }),
		...(unseen && { unseen }),
		here: talkSeenBy(voice, viewer)?.id ?? own,
		communication: communicationOf(voice)
	};
	if (voice.call && (isStoryteller(viewer) || voice.phase === 'day')) view.call = voice.call;
	if (inCall(voice, viewer)) view.called = true;
	if (voice.movementLocked) view.movementLocked = true;
	return view;
}
