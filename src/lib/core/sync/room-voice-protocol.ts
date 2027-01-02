/**
 * Messages for online play's voice and video (spike, see room-voice.ts), on the room's own
 * WebSocket. They are kept apart from the room's other messages (room-protocol.ts): a phone or
 * Storyteller app without voice never sends them, and ignores the room's replies, so no
 * protocol version bump is needed while this is a spike.
 */
import {
	cleanReaction,
	MAX_CHAT_TEXT,
	SPECTATORS,
	type ChatChannel,
	type ChatMessage,
	type Reaction
} from './room-chat.ts';
import type { ChatLine } from './chat-lines.ts';
import type { TypingChat } from './chat-typing.ts';
import { SEEN_OUTSIDE } from '#lib/core/data/ruleset/parts/communication.ts';
import { isImageHash } from './room-images.ts';
import type { CallServers } from './call-computers.ts';
import type { DeviceKeys } from './call-locks.ts';
import type { Lines } from './call-upload.ts';
import { discordLink } from './call-link.ts';
import type { VoiceMove } from './room-voice-moves.ts';
import type { TalkClientMessage, TalkRule } from './room-voice-talks.ts';
import type { PublishedTrack } from './room-voice-pulls.ts';
import type { CallPart, Communication, MediaKind, VoicePhase, VoiceView } from './room-voice.ts';

/** A track this device publishes on its connection: where (`mid`), its name, kind, and if it is `idle`. */
export interface LocalTrack extends PublishedTrack {
	mid: string;
}

/** What a phone or the Storyteller's app may send. */
export type VoiceClientMessage =
	/** Private talks, checked and applied apart (room-voice-talks.ts). */
	| TalkClientMessage
	/** This device wants voice: the room answers with `voice-ice` and `voice-view`. */
	| { type: 'voice-ready' }
	/**
	 * Join the call: an SDP offer for its own tracks, or none to listen only; `mirrored` when
	 * this device's camera picture is shown mirrored (`voice-mirror`), and `locked` when it locks
	 * all it sends (call-locks.ts).
	 */
	| {
			type: 'voice-join';
			sdp?: string;
			tracks?: LocalTrack[];
			mirrored?: true;
			locked?: true;
	  }
	/** This device's connection to the SFU is up: the room may now send it others' tracks. */
	| { type: 'voice-connected' }
	/** The device's SDP answer to the room's last `voice-offer`. */
	| { type: 'voice-answer'; sdp: string }
	| { type: 'voice-leave' }
	/** Go to a room (or `town`). The Storyteller may name a `member` to move them. */
	| { type: 'voice-move'; room: string; member?: string }
	/** Show `speaker`'s face big here: their camera's large picture; none goes back to small. */
	| { type: 'voice-spotlight'; speaker?: string }
	/**
	 * Faces this device can't see now (scrolled away, or the app in the background): no camera of
	 * theirs. With `all`, `but` is the one its small call window still shows (M186). `faces`: its
	 * connection is too slow for anyone's. `screen`: it shows the board instead of the shared screen.
	 */
	| {
			type: 'voice-unseen';
			all?: true;
			but?: string;
			speakers?: string[];
			faces?: true;
			screen?: true;
	  }
	/**
	 * This device turned its camera off or back on: the room stops sending it to anyone while
	 * off, so the others see their picture in its place (Trevor, 2026-12-17: "replace black
	 * screen with their profile picture").
	 */
	| { type: 'voice-camera'; on: boolean }
	/** This device turned its microphone off (it sends nothing) or back on. */
	| { type: 'voice-mic'; on: boolean }
	/** This device sends its large picture now, as the room asked (`voice-large`). */
	| { type: 'voice-large' }
	/** This device's connection is too slow for all it sends (call-quality.ts), or no longer. */
	| { type: 'voice-slow'; on: boolean }
	/** A quick emoji on this person's own face, for those who see them now (room-reactions.ts). */
	| { type: 'voice-react'; emoji: Reaction }
	/**
	 * This device shares its screen, or stops (room-screens.ts); with `member`, whoever runs the
	 * room stops that person's.
	 */
	| { type: 'voice-screen'; on: boolean; member?: string }
	/**
	 * Mirror this device's camera picture (left and right swapped) for everyone in the call: a
	 * camera that sends it the wrong way round. Each device flips it on screen; nothing is
	 * re-encoded.
	 */
	| { type: 'voice-mirror'; mirrored: boolean }
	/**
	 * Room chat (room-chat.ts): to everyone who would hear this device speak now; with `channel`
	 * spectators, to the spectators and the Storyteller; with `to`, privately to that one person.
	 * `replyTo` names the line it answers.
	 */
	| { type: 'voice-chat'; text: string; channel?: ChatChannel; to?: string; replyTo?: string }
	/** This device's own line `id` now says `text`; everyone who got it sees the change. */
	| { type: 'voice-chat-edit'; id: string; text: string }
	/** Adds (`on`) or takes back a reaction to line `id`. */
	| { type: 'voice-chat-react'; id: string; emoji: Reaction; on: boolean }
	/** Pins (`on`) or unpins line `id`, for everyone who got it. */
	| { type: 'voice-chat-pin'; id: string; on: boolean }
	/** This device's own line `id` goes, for everyone who got it: where the room keeps it (slow-chat.ts). */
	| { type: 'voice-chat-delete'; id: string }
	/**
	 * Everyone this device's person blocked here, by speaker id (features/voice/chat/room-blocks):
	 * a slow game's room, which writes to people who are away, holds back their private messages.
	 */
	| { type: 'voice-chat-blocks'; people: string[] }
	/** Someone types here now, in the chat a `voice-chat` with this `channel` or `to` goes to. */
	| { type: 'voice-chat-typing'; channel?: ChatChannel; to?: string; stop?: true }
	/** The devices of people who hear this one may write captions of its voice (transcribe-rules.ts). */
	| { type: 'voice-transcribe-me'; on: boolean }
	/**
	 * This person's own recording choices for this game (record-rules.ts chooseOwn): their voice,
	 * their camera, and that they said they are 18 or over (Trevor, 2026-12-22).
	 */
	| { type: 'voice-record-me'; voice: boolean; camera: boolean; adult: boolean }
	// The Storyteller's only:
	/** Everything on or off, or with `kind` only the call's voice, its video, or typed chat. */
	| { type: 'voice-on'; on: boolean; kind?: CallPart }
	/** People may share a screen, with voice and video on or not. */
	| { type: 'voice-screens'; on: boolean }
	/** People may send quick emoji, with voice and video on or not. */
	| { type: 'voice-reactions'; on: boolean }
	/** The call is `external`, with a `link` (call-link.ts) or none; or back in the app without it. */
	| { type: 'voice-discord'; external?: true; link?: string }
	/**
	 * Where the call runs (call-computers.ts): the Storyteller picks a computer someone offered,
	 * or our servers with none.
	 */
	| { type: 'voice-server'; computer?: string }
	/** The person whose computer was picked agrees to run the call on it, or doesn't. */
	| { type: 'voice-server-answer'; yes: boolean }
	/**
	 * Someone's own computer: taken back (`off`), or said to be theirs with its program's `key`,
	 * as they came back to the room as someone else.
	 */
	| { type: 'voice-computer'; off?: true; key?: string }
	| { type: 'voice-phase'; phase: VoicePhase }
	| { type: 'voice-open-room'; name: string; cap?: number; look?: string }
	| { type: 'voice-close-room'; room: string }
	| { type: 'voice-room-name'; room: string; name: string }
	/** Its background, by its file's hash in the room; none takes it away. */
	| { type: 'voice-room-look'; room: string; look?: string }
	/** How many rooms besides Town; extra ones close, new ones are named Room 1, Room 2... */
	| { type: 'voice-rooms'; count: number }
	/** How many people a room holds; none lets anyone in. */
	| { type: 'voice-room-cap'; room: string; cap?: number }
	/** Send the history of who went where (`voice-history`). */
	| { type: 'voice-history' }
	| { type: 'voice-lock-room'; room: string; locked: boolean }
	| { type: 'voice-call'; members: string[] }
	/** Everyone back to Town. */
	| { type: 'voice-all-to-town' }
	/** Players may move themselves (`free`), or only the Storyteller moves them. */
	| { type: 'voice-movement'; free: boolean }
	| { type: 'voice-listen'; on: boolean }
	/**
	 * How the game lets people talk: its communication part, and whether its dead may speak (its
	 * death part's `speak`; left out, they may), and the seats that may not speak by day.
	 */
	| {
			type: 'voice-communication';
			rules: Communication;
			deadSpeak?: boolean;
			silentSeats?: string[];
	  }
	/** Each device keeps the lines it heard after the game (`on`), or forgets them (no screen yet). */
	| { type: 'voice-transcribe-keep'; on: boolean }
	/** Recording for the game (Pro, core/record). */
	| { type: 'voice-record'; on: boolean };

/** Another person's track arriving on this device's connection. */
export interface IncomingTrack {
	mid: string;
	speaker: string;
	track: string;
}

/** What the room sends about voice. */
/**
 * Recording: whether this server can, whether the Storyteller turned it on,
 * whether this device's own voice is recorded, whose voices are now, and this device's own
 * listen key for the game's recording.
 */
export interface VoiceRecording {
	available: boolean;
	on: boolean;
	/** This person's own voice is recorded (they said yes this game). */
	me: boolean;
	/** This person's own camera is recorded, by their own device, while recording is on. */
	camera: boolean;
	/** Whose voices are recorded now. */
	speakers: string[];
	/** Whose cameras are recorded now. */
	cameras: string[];
	recording?: { id: string; key: string };
	/** When starting a recording was last refused: its owner's space is full (record-rules.ts). */
	full?: number;
}

/** The computer that carries a call instead of our servers, as each device hears of it. */
export interface CallComputer {
	id: string;
	/** Whose it is, by their id in the call; left out for someone who isn't in the room now. */
	by?: string;
	/** It is this device's own person's, who isn't asked about it. */
	mine?: true;
}

export type VoiceServerMessage =
	/** Where the call can run and runs now, for Servers in the Call view. */
	| ({ type: 'voice-servers' } & CallServers)
	/**
	 * Voice isn't set up on this server (no Realtime app), the Storyteller hasn't turned it on,
	 * the room's call has as many spectators as it takes, this month's data is used up
	 * (voice-limits.ts), or this browser can't lock what it sends.
	 */
	| {
			type: 'voice-unavailable';
			reason: 'not-set-up' | 'off' | 'full' | 'budget' | 'suspended' | 'no-lock';
	  }
	/** Cameras stopped for everyone: this month's data is nearly used up. Voice carries on. */
	| { type: 'voice-cameras-off' }
	/** Cameras may be on: on joining, and when a new month's data brings them back. */
	| { type: 'voice-cameras-on' }
	/**
	 * Send this device's large picture (`on`), as someone shows its face big, or stop. `lines` is
	 * the largest it may be, 480 when left out. The device answers `voice-large` once it sends it.
	 */
	| { type: 'voice-large'; on: boolean; lines?: Lines }
	/**
	 * Where to connect: STUN and, when set up, short-lived TURN servers. `locked`: someone's
	 * own computer carries the call, so a device locks what it sends (call-locks.ts).
	 */
	| {
			type: 'voice-ice';
			iceServers: { urls: string[]; username?: string; credential?: string }[];
			locked?: true;
			/** Whose computer that is; `id` tells one person's from another's. */
			computer?: CallComputer;
	  }
	/** What this device locks its voice and camera with, and opens the others' with. */
	| ({ type: 'voice-keys' } & DeviceKeys)
	/** Joined: the SFU's answer to the device's offer, when it sent one. */
	| { type: 'voice-joined'; sdp?: string }
	/** People's tracks to receive: answer this offer with `voice-answer`. */
	| { type: 'voice-offer'; sdp: string; tracks: IncomingTrack[] }
	/** Tracks the room stopped sending, by `mid`. */
	| { type: 'voice-closed'; mids: string[] }
	/** Whose camera pictures to show mirrored (`voice-mirror`), by speaker id: all of them. */
	| { type: 'voice-mirrors'; speakers: string[] }
	/** Whose connection is slow (`voice-slow`), by speaker id: all of them, for a mark by their name. */
	| { type: 'voice-slows'; speakers: string[] }
	/** The voice room as this device may know it, with the names of the people in it. */
	| {
			type: 'voice-view';
			on: boolean;
			view?: VoiceView;
			names: Record<string, string>;
			/** The colour each picked for their name, when they picked one. */
			colours?: Record<string, string>;
			/** Each speaker's own picture in the room, by its hash (room-images.ts), when they have one. */
			pictures?: Record<string, string>;
			/** Each seated speaker's seat id, so their face can sit on their seat. */
			seats?: Record<string, string>;
			/** This device's own speaker id, for its own face. */
			you?: string;
			/** This device may type in room chat now. */
			chat?: true;
			/** This device may send a quick emoji reaction now. */
			react?: true;
			/** Quick emoji are off for the whole room, so no device has the button. */
			noReactions?: true;
			/** People may share a screen (`voice-screens`), and this device may now. */
			screens?: true;
			mayShare?: true;
			/** Whose screen this device sees now, or its own. */
			screen?: string;
			/** The Storyteller turned the call's voice off, its video, or typed chat (VoiceState). */
			noVoice?: true;
			noVideo?: true;
			noChat?: true;
			/** The room's call is outside the app. */
			external?: true;
			/** The external call's link, when it has one: a button on every phone. */
			discord?: string;
			/** What this device may not send, as a spectator who only listens or watches. */
			cantSend?: MediaKind[];
			/** Cameras are opened large enough for an HD face: with Pro, or on someone's own computer. */
			pro?: true;
			/** The game has Pro (room-pro.ts), so our servers carry HD too. */
			paid?: true;
			/** Someone's own computer carries the call, not our servers (call-host.ts). */
			onHost?: true;
			/** This device may read and type in the spectators' chat (a spectator or the Storyteller). */
			spectatorChat?: true;
			/** Who this device may message privately now, by speaker id. */
			privateTo?: string[];
			/** The room keeps private messages too (slow-chat.ts), so people may delete their own. */
			keepsChat?: true;
	  }
	/** A room chat message for this device, its own included. */
	| { type: 'voice-chat'; message: ChatMessage }
	/** Line `id` was changed by its sender to `text`, at `at`. */
	| { type: 'voice-chat-edit'; id: string; text: string; at: number }
	/** `from` added (`on`) or took back a reaction to line `id`. */
	| { type: 'voice-chat-react'; id: string; from: string; emoji: Reaction; on: boolean }
	/** `from` sent a quick emoji: on their face for a moment. */
	| { type: 'voice-react'; from: string; emoji: Reaction }
	/** Someone who got line `id` pinned (`on`) or unpinned it. */
	| { type: 'voice-chat-pin'; id: string; on: boolean }
	/** Whoever wrote line `id` deleted it. */
	| { type: 'voice-chat-delete'; id: string }
	/** `from` types now, in the room chat, the spectators' or their private one with this device. */
	| { type: 'voice-chat-typing'; from: string; chat: TypingChat; stop?: true }
	/** Who went where by day, oldest first: the Storyteller's only. */
	| { type: 'voice-history'; moves: VoiceMove[] }
	/**
	 * Captions: whether this device agreed to its voice being captioned (`me`), and everyone who
	 * did. That is their choice and nothing of the game, so it never tells who talks to whom. The
	 * room doesn't know who reads captions: their own device writes them (features/voice/captions).
	 */
	| {
			type: 'voice-transcribing';
			/** Each device keeps the lines it heard after the game. */
			kept: boolean;
			me: boolean;
			speakers: string[];
	  }
	/** Recording: VoiceRecording. */
	| ({ type: 'voice-recording' } & VoiceRecording)
	/**
	 * On connecting, the Town messages this device was meant to get while the game goes on
	 * (worker/room-kept-chat.ts), oldest first, the ones it has too. In a slow game its private
	 * ones as well, and they are `all` there are: what isn't among them has been deleted.
	 */
	| { type: 'voice-chat-kept'; lines: ChatLine[]; all?: true }
	/**
	 * To a follower (room-follow.ts): lines the player they follow gets, as they come, or on
	 * connecting Town's since they follow.
	 */
	| { type: 'voice-chat-followed'; lines: ChatLine[] }
	| { type: 'voice-error'; reason: string };

const CLIENT_TYPES = new Set([
	'voice-ready',
	'voice-connected',
	'voice-join',
	'voice-answer',
	'voice-leave',
	'voice-move',
	'voice-chat',
	'voice-chat-edit',
	'voice-chat-react',
	'voice-chat-pin',
	'voice-chat-delete',
	'voice-chat-blocks',
	'voice-chat-typing',
	'voice-spotlight',
	'voice-unseen',
	'voice-camera',
	'voice-mic',
	'voice-large',
	'voice-slow',
	'voice-react',
	'voice-screen',
	'voice-screens',
	'voice-reactions',
	'voice-mirror',
	'voice-on',
	'voice-discord',
	'voice-server',
	'voice-server-answer',
	'voice-computer',
	'voice-phase',
	'voice-open-room',
	'voice-close-room',
	'voice-rooms',
	'voice-room-cap',
	'voice-history',
	'voice-lock-room',
	'voice-call',
	'voice-all-to-town',
	'voice-room-name',
	'voice-room-look',
	'voice-movement',
	'voice-listen',
	'voice-communication',
	'voice-transcribe-keep',
	'voice-transcribe-me',
	'voice-record',
	'voice-record-me'
]);

/** The largest offer a device joins with: its own microphone and camera, on a new connection. */
const MAX_SDP = 64 * 1024;
/** More seats than a game has. */
const MAX_SILENT_SEATS = 64;
/** A device tells the room of at most this many people it blocked. */
export const MAX_BLOCKS = 64;
/** The largest answer a device gives: its offer stops growing at `FULL_OFFER`. */
const MAX_ANSWER = 224 * 1024;
/**
 * An offer this long makes a device join again on a new connection. The call server never uses
 * a stopped track's place again, so every camera that comes back adds about 1,100 characters to
 * the offer and 800 to the answer (measured on Cloudflare, Dec 22): a call with a dozen cameras
 * gets here after some fourteen trips to another app. A new connection starts small.
 */
export const FULL_OFFER = 160 * 1024;
const isMid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-z]{1,8}$/i.test(v);
const isName = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,16}$/.test(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;
const okText = (v: unknown): v is string => typeof v === 'string' && v.length <= 4 * MAX_CHAT_TEXT;

const MODES = ['open', 'call', 'off'];
const PRIVATE_RULES = ['none', 'neighbours', 'anyone'];
const TALK_RULES: readonly string[] = [...SEEN_OUTSIDE, 'off'] satisfies TalkRule[];

function cleanPhaseRules(raw: unknown): Communication['day'] | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const r = raw as Record<string, unknown>;
	const mode = (v: unknown) => MODES.includes(v as string);
	if (!mode(r.voice) || !mode(r.video) || !mode(r.chat)) return null;
	if (!PRIVATE_RULES.includes(r.private as string)) return null;
	return {
		voice: r.voice,
		video: r.video,
		chat: r.chat,
		private: r.private
	} as Communication['day'];
}

/** A game's communication part as a device sent it; `null` when it isn't one. */
export function cleanCommunication(raw: unknown): Communication | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const r = raw as Record<string, unknown>;
	const day = cleanPhaseRules(r.day);
	const night = cleanPhaseRules(r.night);
	if (!day || !night) return null;
	if (r.chatOnMove !== 'forget' && r.chatOnMove !== 'keep') return null;
	const { spectatorChat, spectatorVoice, spectatorVideo } = r;
	if (typeof spectatorChat !== 'boolean') return null;
	if (typeof spectatorVoice !== 'boolean' || typeof spectatorVideo !== 'boolean') return null;
	const side = r.storyteller as Record<string, unknown> | null | undefined;
	const way = (v: unknown) => v === 'one-way' || v === 'two-way';
	if (typeof side !== 'object' || !side || !way(side.inPerson) || !way(side.online)) return null;
	const talks = (v: unknown) => v === undefined || TALK_RULES.includes(v as string);
	if (!talks(r.talksDay) || !talks(r.talksNight)) return null;
	const placesSeen = SEEN_OUTSIDE.find((seen) => seen === r.placesSeen);
	if (r.placesSeen !== undefined && !placesSeen) return null;
	const storyteller = {
		inPerson: side.inPerson,
		online: side.online
	} as Communication['storyteller'];
	return {
		day,
		night,
		...(r.talksDay !== undefined && { talksDay: r.talksDay as TalkRule }),
		...(r.talksNight !== undefined && { talksNight: r.talksNight as TalkRule }),
		...(placesSeen && { placesSeen }),
		chatOnMove: r.chatOnMove,
		spectatorChat,
		spectatorVoice,
		spectatorVideo,
		storyteller
	};
}

/** Microphone, camera small and large, screen, and the spare place. */
const MAX_TRACKS = 5;

function cleanTracks(raw: unknown): LocalTrack[] | null {
	if (raw === undefined) return [];
	if (!Array.isArray(raw) || raw.length > MAX_TRACKS) return null;
	const tracks: LocalTrack[] = [];
	for (const t of raw as Record<string, unknown>[]) {
		if (typeof t !== 'object' || t === null) return null;
		if (!isMid(t.mid) || !isName(t.name) || (t.kind !== 'audio' && t.kind !== 'video')) return null;
		tracks.push({
			mid: t.mid,
			name: t.name,
			kind: t.kind,
			...(t.idle === true && { idle: true })
		});
	}
	return tracks;
}

/** A voice message from a device, checked; `null` when it isn't one or is malformed. */
export function parseVoiceMessage(raw: unknown): VoiceClientMessage | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const m = raw as Record<string, unknown>;
	if (typeof m.type !== 'string' || !CLIENT_TYPES.has(m.type)) return null;
	const sdpOk = (v: unknown, max: number) =>
		typeof v === 'string' && v.length > 0 && v.length <= max;
	switch (m.type) {
		case 'voice-join': {
			const tracks = cleanTracks(m.tracks);
			if (!tracks) return null;
			const locked = m.locked === true && { locked: true as const };
			if (m.sdp === undefined) return tracks.length ? null : { type: 'voice-join', ...locked };
			if (!sdpOk(m.sdp, MAX_SDP)) return null;
			const mirrored = m.mirrored === true && { mirrored: true as const };
			return { type: 'voice-join', sdp: m.sdp as string, tracks, ...mirrored, ...locked };
		}
		case 'voice-answer':
			return sdpOk(m.sdp, MAX_ANSWER) ? { type: 'voice-answer', sdp: m.sdp as string } : null;
		case 'voice-ready':
		case 'voice-connected':
		case 'voice-large':
		case 'voice-leave':
		case 'voice-all-to-town':
		case 'voice-history':
			return { type: m.type };
		case 'voice-move':
			if (typeof m.room !== 'string') return null;
			return typeof m.member === 'string'
				? { type: 'voice-move', room: m.room, member: m.member }
				: { type: 'voice-move', room: m.room };
		case 'voice-chat': {
			// Cleaned and cut by the room (cleanChatText); only clearly oversized text is refused here.
			if (!okText(m.text)) return null;
			if (m.channel !== undefined && m.channel !== 'room' && m.channel !== SPECTATORS) return null;
			if (m.to !== undefined && (!isId(m.to) || m.channel !== undefined)) return null;
			if (m.replyTo !== undefined && !isId(m.replyTo)) return null;
			return {
				type: 'voice-chat',
				text: m.text,
				...(m.channel === SPECTATORS && { channel: SPECTATORS }),
				...(m.to !== undefined && { to: m.to as string }),
				...(m.replyTo !== undefined && { replyTo: m.replyTo as string })
			};
		}
		case 'voice-chat-edit':
			return isId(m.id) && okText(m.text)
				? { type: 'voice-chat-edit', id: m.id, text: m.text }
				: null;
		case 'voice-chat-react': {
			const emoji = cleanReaction(m.emoji);
			return isId(m.id) && emoji && typeof m.on === 'boolean'
				? { type: 'voice-chat-react', id: m.id, emoji, on: m.on }
				: null;
		}
		case 'voice-react': {
			const emoji = cleanReaction(m.emoji);
			return emoji ? { type: 'voice-react', emoji } : null;
		}
		case 'voice-screens':
			return typeof m.on === 'boolean' ? { type: 'voice-screens', on: m.on } : null;
		case 'voice-reactions':
			return typeof m.on === 'boolean' ? { type: 'voice-reactions', on: m.on } : null;
		case 'voice-screen': {
			if (typeof m.on !== 'boolean') return null;
			if (m.member === undefined) return { type: 'voice-screen', on: m.on };
			return isId(m.member) ? { type: 'voice-screen', on: m.on, member: m.member } : null;
		}
		case 'voice-chat-pin':
			return isId(m.id) && typeof m.on === 'boolean'
				? { type: 'voice-chat-pin', id: m.id, on: m.on }
				: null;
		case 'voice-chat-delete':
			return isId(m.id) ? { type: 'voice-chat-delete', id: m.id } : null;
		case 'voice-chat-blocks':
			return Array.isArray(m.people)
				? { type: 'voice-chat-blocks', people: m.people.filter(isId).slice(0, MAX_BLOCKS) }
				: null;
		case 'voice-chat-typing':
			if (m.to !== undefined && !isId(m.to)) return null;
			return {
				type: 'voice-chat-typing',
				...(m.to !== undefined
					? { to: m.to }
					: m.channel === SPECTATORS && { channel: SPECTATORS }),
				...(m.stop === true && { stop: true })
			};
		case 'voice-communication': {
			const rules = cleanCommunication(m.rules);
			if (!rules) return null;
			const silentSeats = Array.isArray(m.silentSeats)
				? m.silentSeats.filter(isId).slice(0, MAX_SILENT_SEATS)
				: [];
			return {
				type: 'voice-communication',
				rules,
				...(m.deadSpeak === false && { deadSpeak: false }),
				...(silentSeats.length > 0 && { silentSeats })
			};
		}
		case 'voice-spotlight':
			if (m.speaker === undefined) return { type: 'voice-spotlight' };
			return typeof m.speaker === 'string' && m.speaker.length <= 64
				? { type: 'voice-spotlight', speaker: m.speaker }
				: null;
		case 'voice-camera':
		case 'voice-mic':
			return typeof m.on === 'boolean' ? { type: m.type, on: m.on } : null;
		case 'voice-unseen': {
			if (m.all === true) {
				const but = typeof m.but === 'string' && m.but.length <= 64 ? m.but : undefined;
				return { type: 'voice-unseen', all: true, ...(but && { but }) };
			}
			const speakers = m.speakers ?? [];
			return Array.isArray(speakers) &&
				speakers.every((s) => typeof s === 'string' && s.length <= 64)
				? {
						type: 'voice-unseen',
						speakers: (speakers as string[]).slice(0, 40),
						...(m.faces === true && { faces: true as const }),
						...(m.screen === true && { screen: true as const })
					}
				: null;
		}
		case 'voice-mirror':
			return typeof m.mirrored === 'boolean'
				? { type: 'voice-mirror', mirrored: m.mirrored }
				: null;
		case 'voice-phase':
			return m.phase === 'day' || m.phase === 'night'
				? { type: 'voice-phase', phase: m.phase }
				: null;
		case 'voice-open-room':
			if (typeof m.name !== 'string') return null;
			return {
				type: 'voice-open-room',
				name: m.name,
				...(typeof m.cap === 'number' && { cap: m.cap }),
				...(isImageHash(m.look) && { look: m.look })
			};
		case 'voice-close-room':
			return typeof m.room === 'string' ? { type: 'voice-close-room', room: m.room } : null;
		case 'voice-rooms':
			return typeof m.count === 'number' ? { type: 'voice-rooms', count: m.count } : null;
		case 'voice-room-cap':
			if (typeof m.room !== 'string') return null;
			if (m.cap === undefined) return { type: 'voice-room-cap', room: m.room };
			return typeof m.cap === 'number'
				? { type: 'voice-room-cap', room: m.room, cap: m.cap }
				: null;
		case 'voice-room-look':
			if (typeof m.room !== 'string') return null;
			if (m.look === undefined) return { type: 'voice-room-look', room: m.room };
			return isImageHash(m.look) ? { type: 'voice-room-look', room: m.room, look: m.look } : null;
		case 'voice-room-name':
			return typeof m.room === 'string' && typeof m.name === 'string'
				? { type: 'voice-room-name', room: m.room, name: m.name }
				: null;
		case 'voice-lock-room':
			return typeof m.room === 'string' && typeof m.locked === 'boolean'
				? { type: 'voice-lock-room', room: m.room, locked: m.locked }
				: null;
		case 'voice-movement':
			return typeof m.free === 'boolean' ? { type: 'voice-movement', free: m.free } : null;
		case 'voice-on':
			if (typeof m.on !== 'boolean') return null;
			if (m.kind === undefined) return { type: 'voice-on', on: m.on };
			return m.kind === 'audio' || m.kind === 'video' || m.kind === 'chat'
				? { type: 'voice-on', on: m.on, kind: m.kind }
				: null;
		case 'voice-discord': {
			if (m.link === undefined)
				return { type: 'voice-discord', ...(m.external === true && { external: true }) };
			const link = discordLink(m.link);
			return link ? { type: 'voice-discord', external: true, link } : null;
		}
		case 'voice-server':
			return {
				type: 'voice-server',
				...(typeof m.computer === 'string' && { computer: m.computer.slice(0, 40) })
			};
		case 'voice-server-answer':
			return { type: 'voice-server-answer', yes: m.yes === true };
		case 'voice-computer':
			return {
				type: 'voice-computer',
				...(m.off === true && { off: true as const }),
				...(typeof m.key === 'string' && m.key.length <= 200 && { key: m.key })
			};
		case 'voice-transcribe-keep':
			return typeof m.on === 'boolean' ? { type: 'voice-transcribe-keep', on: m.on } : null;
		case 'voice-record-me':
			return typeof m.voice === 'boolean' &&
				typeof m.camera === 'boolean' &&
				typeof m.adult === 'boolean'
				? { type: 'voice-record-me', voice: m.voice, camera: m.camera, adult: m.adult }
				: null;
		case 'voice-call':
			return Array.isArray(m.members) && m.members.every((id) => typeof id === 'string')
				? { type: 'voice-call', members: (m.members as string[]).slice(0, 40) }
				: null;
		default:
			return typeof m.on === 'boolean' ? ({ type: m.type, on: m.on } as VoiceClientMessage) : null;
	}
}

/** The Storyteller's own messages, which a phone may not send. */
export function storytellerOnly(message: VoiceClientMessage): boolean {
	return ![
		'voice-ready',
		'voice-connected',
		'voice-join',
		'voice-answer',
		'voice-leave',
		'voice-move',
		'voice-chat',
		'voice-chat-edit',
		'voice-chat-react',
		'voice-chat-pin',
		'voice-chat-delete',
		'voice-chat-blocks',
		'voice-chat-typing',
		'voice-spotlight',
		'voice-unseen',
		'voice-camera',
		'voice-mic',
		'voice-large',
		'voice-slow',
		'voice-react',
		'voice-screen',
		'voice-transcribe-me',
		'voice-record-me',
		'voice-mirror',
		'voice-server-answer',
		'voice-computer'
	].includes(message.type);
}
