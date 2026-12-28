/**
 * A group's voice channels (Trevor, 2026-12-27: "Allow having multiple voice channels rooms, as
 * they may be devoted to specific functions"): calls the people in a group's chat join outside a
 * game. The server object (worker/voice-channel/) runs a room's own call for them, by the same
 * rules (room-voice.ts), with what this file adds: who runs it, who never meets whom, who may use
 * a camera, and how long it goes on with nobody talking. Nothing here is a game's.
 */
import type { ChannelStanding } from './room-voice.ts';

/** People in one channel at once. */
export const MAX_IN_CHANNEL = 20;
/** Cameras on in one channel at once: video is most of what a call costs. */
export const MAX_CHANNEL_CAMERAS = 10;
/** Nobody has talked for this long: cameras go off, and anyone may turn theirs on again. */
export const QUIET_CAMERAS_MS = 10 * 60 * 1000;
/** Nobody has talked for this long: the call ends. */
export const QUIET_END_MS = 30 * 60 * 1000;
/** How often a channel in use checks who may still be there, and how long it has been quiet. */
export const CHANNEL_CHECK_MS = 60 * 1000;
/** A device says that its person talked at most this often. */
export const SPOKE_EVERY_MS = 60 * 1000;

/**
 * The month's data at which channels lose cameras, then end: before games do (voice-limits.ts),
 * so an evening in a channel never costs anyone their game's call.
 */
export const CHANNEL_LIMITS = { audioOnlyGb: 600, stopGb: 800 } as const;

/** Someone in a channel, as its server object keeps them while they are there. */
export interface ChannelPerson {
	/** The id they talk under: never their account's. */
	id: string;
	account: string;
	name: string;
	icon: string | null;
	/** Everyone they blocked or who blocked them, by account. */
	apart: readonly string[];
	/** They said they are old enough for a camera here. */
	adult: boolean;
	owner: boolean;
	/** Whose camera or screen they reported, by speaker id. */
	hides: readonly string[];
}

export const keptApart = (one: ChannelPerson, other: ChannelPerson): boolean =>
	one.apart.includes(other.account) || other.apart.includes(one.account);

/** Whether as many cameras are on as may be. `on`: whose are, by speaker id. */
export const camerasFull = (on: readonly string[]): boolean => on.length >= MAX_CHANNEL_CAMERAS;

/** What the call's rules hold of `person` among `people`, with the cameras of `on` on. */
export function standingOf(
	person: ChannelPerson,
	people: readonly ChannelPerson[],
	on: readonly string[]
): ChannelStanding {
	const avoids = people
		.filter((other) => other !== person && keptApart(person, other))
		.map((other) => other.id);
	const hides = person.hides.filter((id) => people.some((other) => other.id === id));
	return {
		...(person.owner && { runs: true as const }),
		...(avoids.length > 0 && { avoids }),
		...(hides.length > 0 && { hides }),
		...((!person.adult || (camerasFull(on) && !on.includes(person.id))) && {
			voiceOnly: true as const
		})
	};
}

/** What a channel does about its quiet, `quiet` ms after someone last talked. */
export function quietStep(quiet: number): 'none' | 'cameras' | 'end' {
	if (quiet >= QUIET_END_MS) return 'end';
	return quiet >= QUIET_CAMERAS_MS ? 'cameras' : 'none';
}

/** Someone in a channel, as another person there or in the group's chat sees them. */
export interface ChannelFace {
	username: string;
	icon: string | null;
}

/**
 * A game someone took from a channel to a room of their own (Trevor, 2026-12-27: "could also be
 * converted into game rooms"), for as long as that room has people in it.
 */
export interface ChannelGame {
	/** Who started it, by username. */
	by: string;
	/** The room's code. */
	code: string;
	/** How many are in the room. */
	here: number;
}

/** Why a channel let someone go, or never let them in. */
export type ChannelClosed =
	/** Not in the group's chat any more, or the channel is gone. */
	| 'gone'
	| 'full'
	| 'suspended'
	/** This month's data for channels is used up. */
	| 'budget'
	/** They joined on another device. */
	| 'moved'
	/** Nobody talked for `QUIET_END_MS`. */
	| 'quiet';

/** What a device in a channel says beside the call's own messages (room-voice-protocol.ts). */
export type ChannelClientMessage =
	/** Its person talked just now. */
	| { type: 'channel-spoke' }
	/** Its person has said they are 18 or over: look at their account again. */
	| { type: 'channel-adult' }
	/** Its person reported the camera or screen of `member`: it stops coming here. */
	| { type: 'channel-hide'; member: string };

export type ChannelServerMessage =
	| {
			type: 'channel-state';
			/** Everyone here this person may meet, themselves included, by speaker id. */
			people: Record<string, ChannelFace>;
			/** This person owns the group. */
			owner?: true;
			/** This person may turn a camera on, as far as their age goes. */
			adult?: true;
			/** As many cameras are on as may be, and theirs isn't one. */
			full?: true;
			/** The game started from here, unless this person and its starter are kept apart. */
			game?: ChannelGame;
	  }
	/** Cameras went off, as nobody had talked for a while. */
	| { type: 'channel-quiet' }
	| { type: 'channel-closed'; reason: ChannelClosed };

export function parseChannelMessage(raw: unknown): ChannelClientMessage | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { type, member } = raw as Record<string, unknown>;
	if (type === 'channel-spoke' || type === 'channel-adult') return { type };
	if (type === 'channel-hide' && typeof member === 'string' && member.length <= 64)
		return { type, member };
	return undefined;
}

/**
 * The call's messages a channel takes. Everything else a room does with its call is refused by not
 * being here: recording, the stream, chat, the Storyteller's switches, other rooms and private
 * talks, and carrying it on someone's own computer.
 */
const CALL_MESSAGES: ReadonlySet<unknown> = new Set([
	'voice-ready',
	'voice-join',
	'voice-connected',
	'voice-answer',
	'voice-leave',
	'voice-spotlight',
	'voice-unseen',
	'voice-camera',
	'voice-mic',
	'voice-large',
	'voice-slow',
	'voice-react',
	'voice-screen',
	'voice-mirror',
	'voice-transcribe-me',
	'voice-moderate'
]);

export const isChannelCallMessage = (raw: unknown): boolean =>
	typeof raw === 'object' && raw !== null && CALL_MESSAGES.has((raw as { type?: unknown }).type);

/** Who is in a voice channel now, and in the game started from it. */
export interface ChannelNow {
	people: ChannelFace[];
	game?: ChannelGame;
}

/** Each of a group's voice channels now, by channel id, as its reader may know. */
export type ChannelsNow = Record<string, ChannelNow>;
