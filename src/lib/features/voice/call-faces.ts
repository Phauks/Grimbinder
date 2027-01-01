/**
 * The faces a device shows in its call (online play, Trevor 2026-12-17: tiles beside the board
 * as mocked): everyone whose voice or camera the room sends it, and its own. The room decides
 * who arrives (core/sync/room-voice.ts), so this only puts them in order.
 */
import { isStoryteller, STORYTELLER } from '#lib/core/sync/room-voice.ts';
import type { ChannelFace } from '#lib/core/sync/voice-channel.ts';
import type { RemoteMedia } from './voice-call.svelte.ts';

export interface CallFace {
	/** Speaker id; `you` for this device's own face. */
	id: string;
	/** Their name in the room, as everyone else sees it on their face. */
	name: string;
	/** The colour they picked for their name (core/profile/name-colour.ts). */
	colour?: string;
	/** Their camera, while it is on and arriving. */
	video?: MediaStream;
	/** Their camera shows left-right swapped: yours always, as a mirror; others' when they chose it. */
	mirrored?: true;
	/** Their own picture, shown while there is no camera (Trevor, 2026-12-17: not a black screen). */
	picture?: string;
	/** Their account's icon, in a group's voice channel, shown while there is no camera. */
	person?: ChannelFace;
	/** The seat they sit in, when they have one: where the board puts their face. */
	seatId?: string;
	you?: true;
}

/** This device's own face's id: never a speaker id, which are member ids or `storyteller`. */
export const YOU = 'you';

/** What of the call the faces come from (VoiceCall's own state). */
export interface FacesOf {
	remote: readonly RemoteMedia[];
	names: Readonly<Record<string, string>>;
	pictures: Readonly<Record<string, string>>;
	/** The colour each picked for their name. */
	colours?: Readonly<Record<string, string>>;
	/** Each seated speaker's seat. */
	seats?: Readonly<Record<string, string>>;
	/** Who chose Mirror my camera, by speaker id. */
	mirrored?: readonly string[];
	/** Everyone in a group's voice channel. */
	people?: Readonly<Record<string, ChannelFace>>;
	/** This device's own speaker id, when the room has said. */
	you?: string;
	local?: MediaStream;
	/** This device's camera is off. */
	cameraOff?: boolean;
}

/**
 * The Storyteller first, then everyone else by name, then this device last, as the mockup
 * (Trevor's pick) has them: a face stays where it is as others join. Your own face only once
 * you have joined.
 */
export function callFaces(call: FacesOf, joined: boolean): CallFace[] {
	const faces = new Map<string, CallFace>();
	for (const media of call.remote) {
		const one = faces.get(media.speaker) ?? faceOf(call, media.speaker);
		if (media.kind === 'video') one.video = media.stream;
		faces.set(media.speaker, one);
	}
	const others = [...faces.values()].sort(storytellerThenName);
	return joined ? [...others, ownFace(call)] : others;
}

/**
 * Everyone in the room but this device (`you`), by speaker id, the Storyteller first and then by
 * name, whether or not they are sending anything now: the volume list, which keeps its rows as
 * people turn their microphones on and off.
 */
export function everyoneElse(
	names: Readonly<Record<string, string>>,
	you: string | undefined
): { id: string; name: string }[] {
	return Object.entries(names)
		.filter(([id]) => id !== you)
		.map(([id, name]) => ({ id, name }))
		.sort(storytellerThenName);
}

/** The room's names without the Storyteller's, for a room that has none (a party game, the Room). */
export function withoutStoryteller(
	names: Readonly<Record<string, string>>
): Record<string, string> {
	return Object.fromEntries(Object.entries(names).filter(([id]) => !isStoryteller(id)));
}

/** The seats of a waiting room's call, where the Storyteller has a place in the ring too. */
export function withStoryteller(
	seats: Readonly<Record<string, string>> | undefined
): Record<string, string> {
	return { ...seats, [STORYTELLER]: STORYTELLER };
}

/** The Storyteller, then any others who run the game, then everyone else. */
const rank = (id: string): number => (id === STORYTELLER ? 0 : isStoryteller(id) ? 1 : 2);

function storytellerThenName(a: { id: string; name: string }, b: { id: string; name: string }) {
	return rank(a.id) - rank(b.id) || a.name.localeCompare(b.name);
}

function faceOf(call: FacesOf, id: string): CallFace {
	const picture = call.pictures[id];
	const seatId = call.seats?.[id];
	const mirrored = call.mirrored?.includes(id);
	const colour = call.colours?.[id];
	const person = call.people?.[id];
	return {
		id,
		name: call.names[id] ?? '',
		...(colour ? { colour } : {}),
		...(picture ? { picture } : {}),
		...(person ? { person } : {}),
		...(seatId ? { seatId } : {}),
		...(mirrored ? { mirrored: true as const } : {})
	};
}

/**
 * The faces of `ids`, in their order, each there even with nothing arriving from it: the people in
 * a private talk, who may have both microphone and camera off.
 */
export function facesFor(call: FacesOf, ids: readonly string[]): CallFace[] {
	const arriving = new Map(callFaces(call, false).map((face) => [face.id, face]));
	return ids.map((id) => arriving.get(id) ?? faceOf(call, id));
}

/**
 * This device's own face, by its name and picture in the room: always there, joined or not,
 * so a phone sees itself as the others will (OwnFace, SeatCamera).
 */
export function ownFace(call: FacesOf): CallFace {
	const own: CallFace = {
		...(call.you ? faceOf(call, call.you) : { name: '' }),
		id: YOU,
		you: true,
		mirrored: true
	};
	if (call.local?.getVideoTracks().length && !call.cameraOff) own.video = call.local;
	return own;
}

/**
 * The faces on the board's seats (the On the seats view, Trevor's pick 2026-12-17: "A"), by
 * seat id: everyone seated, you too, so the middle covers nobody's seat on a phone (Trevor,
 * 2026-12-22). Whoever has no seat, the Storyteller first, is in the middle (BoardCentreCall).
 */
export function seatFaces(faces: readonly CallFace[]): ReadonlyMap<string, CallFace> {
	return new Map(faces.flatMap((face) => (face.seatId ? [[face.seatId, face] as const] : [])));
}

/**
 * The faces in the order this device shows them (the Beside the board view): pinned first, in
 * the order pinned, then the rest in the order dragged (faces never dragged after, in the
 * room's order), and the enlarged one left out, as it shows big (Trevor, 2026-12-17: "we
 * don't need to duplicate", "allow pinning multiples", "allow dragging to rearrange").
 */
export function arrangeFaces(
	faces: readonly CallFace[],
	pinned: readonly string[],
	order: readonly string[],
	spotlit?: string
): CallFace[] {
	const shown = faces.filter((face) => face.id !== spotlit);
	const rank = (id: string) => {
		const at = order.indexOf(id);
		return at === -1 ? order.length : at;
	};
	return [
		...pinned.flatMap((id) => shown.filter((face) => face.id === id)),
		...shown
			.filter((face) => !pinned.includes(face.id))
			.map((face, at) => ({ face, at }))
			.sort((a, b) => rank(a.face.id) - rank(b.face.id) || a.at - b.at)
			.map(({ face }) => face)
	];
}
