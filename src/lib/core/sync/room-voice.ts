/**
 * Online play's voice and video (spike, Trevor 2026-12-17: "make it so ppl can play online
 * now. Similar to the botc app which allows audio, video, and messaging"; "Allow separate
 * rooms ppl can travel to during the day"). Who hears and sees whom is decided here, by the
 * room, never by a phone: the Worker pulls each phone's audio and video from Cloudflare's
 * Realtime SFU for it (worker/room-voice.ts), so a phone can't listen in on a room it isn't in.
 *
 * By day everyone starts in the town square and may go to one of the Storyteller's places to
 * talk privately; those in a place hear and see only each other. By night nobody hears anyone
 * except the Storyteller and the players the Storyteller has called; the Storyteller sees the
 * whole table, as at a real table. The Storyteller can call players by day too, for a private
 * word. Spectators (members with no seat) hear and see the town square only.
 */

/** The town square's place id: everyone is here unless they went somewhere else. */
export const TOWN = 'town';
/** The Storyteller's speaker id; members go by their member id. */
export const STORYTELLER = 'storyteller';
/** At most this many places besides the town square. */
export const MAX_PLACES = 12;
/** A place's name is cut to this length. */
export const MAX_PLACE_NAME = 40;

export type VoicePhase = 'day' | 'night';
export type MediaKind = 'audio' | 'video';

/** A place players can go to by day, made by the Storyteller. */
export interface VoicePlace {
	id: string;
	name: string;
	/** At most this many people at once; none when absent. */
	cap?: number;
	/** Nobody may come in; those in it may leave. */
	locked?: true;
}

/** The room's voice state, kept by the room. */
export interface VoiceRoom {
	phase: VoicePhase;
	/** The places besides the town square. */
	places: VoicePlace[];
	/** Where each member is, by member id; absent means the town square. */
	at: Record<string, string>;
	/** Members the Storyteller is talking with now, apart from everyone else. */
	call?: string[];
	/** By day the Storyteller hears and sees every place without being heard there. */
	storytellerListens?: true;
	/** Spectators are heard and seen in the town square, not only listening. */
	spectatorsSpeak?: true;
}

/** Someone in the room as voice needs them: seated players and spectators. */
export interface VoiceMember {
	memberId: string;
	/** Has a seat in the current game; members with none are spectators. */
	seated: boolean;
}

export function newVoiceRoom(): VoiceRoom {
	return { phase: 'day', places: [], at: {} };
}

/** Where `who` is: a place id, or the town square. */
export function placeOf(voice: VoiceRoom, who: string): string {
	const id = voice.at[who];
	return id && voice.places.some((place) => place.id === id) ? id : TOWN;
}

function inCall(voice: VoiceRoom, who: string): boolean {
	return voice.call?.includes(who) ?? false;
}

function seatedOf(members: readonly VoiceMember[], who: string): boolean {
	return members.find((member) => member.memberId === who)?.seated ?? false;
}

function isMember(members: readonly VoiceMember[], who: string): boolean {
	return members.some((member) => member.memberId === who);
}

/**
 * Whether `listener` receives `speaker`'s `kind` of media. Nobody receives their own. The
 * Storyteller's call comes first: those in it hear only each other and the Storyteller, by
 * day or night.
 */
export function receives(
	voice: VoiceRoom,
	members: readonly VoiceMember[],
	listener: string,
	speaker: string,
	kind: MediaKind
): boolean {
	if (listener === speaker) return false;
	const st = (who: string) => who === STORYTELLER;
	if (!st(listener) && !isMember(members, listener)) return false;
	if (!st(speaker) && !isMember(members, speaker)) return false;
	const listenerCalled = st(listener) || inCall(voice, listener);
	const speakerCalled = st(speaker) || inCall(voice, speaker);
	const callOpen = (voice.call?.length ?? 0) > 0;
	// At night the Storyteller watches the whole table, as at a real one, call or no call.
	const watching =
		voice.phase === 'night' && st(listener) && kind === 'video' && seatedOf(members, speaker);
	if (watching) return true;
	// The Storyteller's call: its people hear and see only each other.
	if (callOpen && (listenerCalled || speakerCalled)) {
		return listenerCalled && speakerCalled;
	}
	// Nobody else sees or hears anyone at night.
	if (voice.phase === 'night') return false;
	// Day. A spectator is in the town square, heard there only when the Storyteller allows.
	if (!st(speaker) && !seatedOf(members, speaker) && !voice.spectatorsSpeak) return false;
	const listenerAt = st(listener) || !seatedOf(members, listener) ? TOWN : placeOf(voice, listener);
	const speakerAt = st(speaker) ? TOWN : placeOf(voice, speaker);
	if (listenerAt === speakerAt) return true;
	// The Storyteller may listen in to the places, unheard there (a room setting).
	return st(listener) && voice.storytellerListens === true;
}

/** The speakers `listener` receives `kind` from, in `speakers`' order. */
export function heardBy(
	voice: VoiceRoom,
	members: readonly VoiceMember[],
	listener: string,
	speakers: readonly string[],
	kind: MediaKind
): string[] {
	return speakers.filter((speaker) => receives(voice, members, listener, speaker, kind));
}

/**
 * `who` goes to `placeId` (or the town square). Players move themselves by day only, and not
 * into a locked or full place; the Storyteller may move anyone at any time. Spectators stay
 * in the town square. Unchanged when not allowed.
 */
export function moveTo(
	voice: VoiceRoom,
	members: readonly VoiceMember[],
	who: string,
	placeId: string,
	byStoryteller = false
): VoiceRoom {
	if (!seatedOf(members, who)) return voice;
	if (placeOf(voice, who) === placeId) return voice;
	if (!byStoryteller && voice.phase !== 'day') return voice;
	const at = { ...voice.at };
	if (placeId === TOWN) {
		delete at[who];
		return { ...voice, at };
	}
	const place = voice.places.find((p) => p.id === placeId);
	if (!place) return voice;
	if (!byStoryteller) {
		if (place.locked) return voice;
		const here = members.filter((m) => m.seated && placeOf(voice, m.memberId) === placeId);
		if (place.cap !== undefined && here.length >= place.cap) return voice;
	}
	at[who] = placeId;
	return { ...voice, at };
}

/** A place's name, trimmed and cut to length; `null` when empty. */
export function cleanPlaceName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	// Control characters are dropped.
	// eslint-disable-next-line no-control-regex
	const bare = raw.replace(/[\u0000-\u001f\u007f]/g, '');
	const name = bare.trim().slice(0, MAX_PLACE_NAME).trim();
	return name || null;
}

/** The Storyteller opens a place named `name` with id `id` (made by the room). */
export function openPlace(voice: VoiceRoom, id: string, name: unknown, cap?: unknown): VoiceRoom {
	const clean = cleanPlaceName(name);
	if (!clean || id === TOWN || voice.places.length >= MAX_PLACES) return voice;
	if (voice.places.some((place) => place.id === id)) return voice;
	const place: VoicePlace = { id, name: clean };
	if (typeof cap === 'number' && Number.isInteger(cap) && cap >= 2) place.cap = cap;
	return { ...voice, places: [...voice.places, place] };
}

/** The Storyteller closes a place; everyone in it goes back to the town square. */
export function closePlace(voice: VoiceRoom, id: string): VoiceRoom {
	if (!voice.places.some((place) => place.id === id)) return voice;
	const at = Object.fromEntries(Object.entries(voice.at).filter(([, place]) => place !== id));
	return { ...voice, places: voice.places.filter((place) => place.id !== id), at };
}

/** The Storyteller locks or unlocks a place. */
export function lockPlace(voice: VoiceRoom, id: string, locked: boolean): VoiceRoom {
	const places = voice.places.map((place) => {
		if (place.id !== id) return place;
		const next = { ...place };
		if (locked) next.locked = true;
		else delete next.locked;
		return next;
	});
	return { ...voice, places };
}

/**
 * Day or night. Nightfall sends everyone back to the town square and ends the Storyteller's
 * call, as everyone closes their eyes at the table.
 */
export function setPhase(voice: VoiceRoom, phase: VoicePhase): VoiceRoom {
	if (voice.phase === phase) return voice;
	if (phase === 'night') return { ...voice, phase, at: {}, call: undefined };
	return { ...voice, phase };
}

/** The Storyteller talks with `memberIds` apart from everyone (seated members only); empty ends it. */
export function setCall(
	voice: VoiceRoom,
	members: readonly VoiceMember[],
	memberIds: readonly string[]
): VoiceRoom {
	const call = [...new Set(memberIds)].filter((id) => seatedOf(members, id));
	return { ...voice, call: call.length ? call : undefined };
}

/** What a member is told of the voice room. */
export interface VoiceView {
	phase: VoicePhase;
	places: VoicePlace[];
	/** Who is in each place besides the town square, by place id, as the table could see. */
	people: Record<string, string[]>;
	/** Where this member is. */
	here: string;
	/** Who the Storyteller is talking with: shown by day only, never at night (eyes are closed). */
	call?: string[];
	/** This member is talking with the Storyteller. */
	called?: true;
}

/**
 * The voice room as `viewer` may know it. By day the table sees who goes where, as people
 * see who walks off together. At night a player knows only whether they are called.
 */
export function voiceView(
	voice: VoiceRoom,
	members: readonly VoiceMember[],
	viewer: string
): VoiceView {
	const people: Record<string, string[]> = {};
	for (const member of members) {
		if (!member.seated || voice.phase === 'night') continue;
		const at = placeOf(voice, member.memberId);
		if (at !== TOWN) (people[at] ??= []).push(member.memberId);
	}
	const view: VoiceView = {
		phase: voice.phase,
		places: voice.places,
		people,
		here: viewer === STORYTELLER ? TOWN : placeOf(voice, viewer)
	};
	if (voice.call && (viewer === STORYTELLER || voice.phase === 'day')) view.call = voice.call;
	if (inCall(voice, viewer)) view.called = true;
	return view;
}
