/**
 * This device in its room's voice and video call (spike for online play, see
 * core/sync/room-voice.ts). One RTCPeerConnection to Cloudflare's Realtime SFU: it sends this
 * device's microphone and camera, and receives the tracks the room offers it. The room decides
 * what arrives; this side only answers its offers, so it can't pick who to hear.
 */
import { moveOnto } from '#lib/ui/drag-reorder.ts';
import { buildInfo } from '#lib/build-info.ts';
import { ROOM_PROTOCOL, type ClientMessage, type ServerMessage } from '#lib/core/sync/room.ts';
import type {
	IncomingTrack,
	LocalTrack,
	VoiceClientMessage,
	VoiceServerMessage
} from '#lib/core/sync/room-voice-protocol.ts';
import { CALL, SPECTATORS, type Reaction } from '#lib/core/sync/room-chat.ts';
import {
	addLine,
	editLine,
	privatePartner,
	reactLine,
	type ChatLine
} from '#lib/core/sync/chat-lines.ts';
import type {
	ModerationAction,
	ModerationClientMessage,
	ModerationServerMessage,
	ModerationView
} from '#lib/core/sync/room-voice-moderation.ts';
import { LAYERS } from '#lib/core/sync/room-voice-pulls.ts';
import { withOpusDtx } from '#lib/core/sync/opus-dtx.ts';
import type { MediaKind, VoicePhase, VoiceView } from '#lib/core/sync/room-voice.ts';
import type { VoiceMove } from '#lib/core/sync/room-voice-moves.ts';
import { RoomSocket } from '#lib/features/room/room-socket.svelte.ts';
import { roomImagePath } from '#lib/core/sync/room-images.ts';
import { CallKeeper, type KeptCall } from './call-keeper.svelte.ts';
import { MediaOpenError, openMedia, openTrack, problemText, thisPlatform } from './call-media.ts';

/** What the call needs of a room socket. */
export type VoiceSocket = Pick<RoomSocket, 'send' | 'listenForVoice'>;

/** Why voice can't be used, in words. */
const UNAVAILABLE: Record<
	Extract<VoiceServerMessage, { type: 'voice-unavailable' }>['reason'],
	string
> = {
	'not-set-up': 'Voice is not set up on this server.',
	off: 'The Storyteller has not started voice.',
	full: 'This call has no room for more spectators.',
	budget: 'Voice and video are off for now: this month’s allowance is used up.'
};

export type VoiceStatus = 'connecting' | 'ready' | 'joining' | 'in' | 'unavailable' | 'failed';

/** Another person's audio or video arriving here. */
export interface RemoteMedia {
	mid: string;
	speaker: string;
	kind: MediaKind;
	stream: MediaStream;
}

/**
 * Each camera sends two pictures (room-voice-pulls.ts LAYERS): a small one for every tile and
 * seat, 240 by 180 at 12 frames a second and at most 100 kbps, the size of the faces it fills
 * (Trevor, 2026-12-18: "I wanna reduce that"; Meet sends its small tiles at 80 to 200 kbps,
 * support.google.com/a/answer/1279090); and a large one, 640 by 480 at 15, sent on only to a
 * phone that shows that face big. Two, not three: browsers send at most two pictures of a
 * 640 by 480 camera (libwebrtc simulcast.cc, kSimulcastFormats). A camera that gives more is
 * scaled down before sending.
 */
const PICTURES = [
	{ rid: LAYERS.large, width: 640, height: 480, maxBitrate: 500_000, fps: 15 },
	{ rid: LAYERS.small, width: 240, height: 180, maxBitrate: 100_000, fps: 12 }
] as const;
/** A voice needs no more than this (Opus speech); with DTX, silence costs next to nothing. */
const VOICE_BITRATE = 24_000;
/** How long the faces a phone can't see must stay so before the room is told. */
const UNSEEN_MS = 600;

/** How much to shrink a camera picture of `width` to `target`; 1 when it is small enough. */
function scaleTo(width: number | undefined, target: number): number {
	return width && width > target ? width / target : 1;
}

/** Room chat keeps at most this many messages on the device. */
const CHAT_KEPT = 200;

/** How long to wait for ICE candidates before sending an offer or answer anyway. */
const GATHER_MS = 1500;

function gathered(pc: RTCPeerConnection): Promise<void> {
	if (pc.iceGatheringState === 'complete') return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			pc.removeEventListener('icegatheringstatechange', check);
			resolve();
		};
		const check = () => pc.iceGatheringState === 'complete' && done();
		pc.addEventListener('icegatheringstatechange', check);
		setTimeout(done, GATHER_MS);
	});
}

export class VoiceCall implements KeptCall {
	status = $state<VoiceStatus>('connecting');
	/** Why voice can't be used here, when `status` is `unavailable` or `failed`. */
	problem = $state<string>();
	/** The room's voice state as this device may know it; `on` false until the Storyteller starts it. */
	on = $state(false);
	view = $state<VoiceView>();
	/**
	 * The call carries voice, and video (Trevor, 2026-12-17: "a game can have one but not the
	 * other"): the Storyteller's Voice and Video switches. One that is off is off on every phone.
	 */
	voiceOn = $state(true);
	videoOn = $state(true);
	/** What the Storyteller's switch turned off here, to turn on again when it is back on. */
	#offByRoom: MediaKind[] = [];
	names = $state<Record<string, string>>({});
	/** Each speaker's picture, where to load it, when they have one: shown while their camera is off. */
	pictures = $state<Record<string, string>>({});
	/** Each seated speaker's seat, as the room last said. */
	seats = $state<Record<string, string>>({});
	/** This device's own speaker id, from the room: its face shows its own name and picture. */
	you = $state<string>();
	/** This device sends in the call (it has a microphone), so its camera can be turned on and off. */
	camera = $state(false);
	/** Who is talking now, by speaker id (CallAudio measures it): their face lights up. */
	speaking = $state<readonly string[]>([]);
	remote = $state<RemoteMedia[]>([]);
	local = $state<MediaStream>();
	muted = $state<Record<MediaKind, boolean>>({ audio: false, video: false });
	/** Who went where by day (the Storyteller's only), oldest first. */
	moves = $state<VoiceMove[]>([]);
	/**
	 * Room chat said where this device is now, oldest first. Nothing is kept anywhere else: it
	 * empties when this device moves to another room, the call or Town.
	 */
	chat = $state<ChatLine[]>([]);
	/** This device may type in room chat now. */
	canChat = $state(false);
	/** Room chat's last message didn't go (not allowed now, or too fast). */
	chatRefused = $state(false);
	/**
	 * What the Storyteller did in the call (room-voice-moderation.ts): to this device, or to
	 * everyone and the camera reports when this is the Storyteller's.
	 */
	moderation = $state<ModerationView>({});
	/**
	 * The spectators' chat, oldest first: spectators and the Storyteller only, never a player.
	 * Kept on this device while it stays in the call; moving rooms doesn't clear it.
	 */
	spectatorChat = $state<ChatLine[]>([]);
	/** This device reads and types in the spectators' chat (a spectator or the Storyteller). */
	canSpectatorChat = $state(false);
	/** The spectators' chat's last message didn't go. */
	spectatorChatRefused = $state(false);
	/**
	 * Private messages, by the other person's speaker id, oldest first. Kept on this device while
	 * it stays in the call; moving rooms doesn't clear them.
	 */
	privateChats = $state<Record<string, ChatLine[]>>({});
	/** Who this device may message privately now, by speaker id (the game decides). */
	privateTo = $state<string[]>([]);
	/** The last private message didn't go. */
	privateRefused = $state(false);
	/** The last edit or reaction didn't go (too fast, or a line the room no longer knows). */
	changeRefused = $state(false);
	/**
	 * When this device last read each chat (chat/conversations.ts), by chat id, in ms since the
	 * epoch: what the chat list's unread counts start from. On this device only, while it is in
	 * the call.
	 */
	chatRead = $state<Record<string, number>>({});
	/** The one face this device shows big, by speaker id: its camera's large picture comes here. */
	spotlit = $state<string>();
	/**
	 * Faces this device keeps first, in the order pinned (Trevor, 2026-12-17: "allow pinning
	 * multiples"; "enlarging is not pinning"). This device's own choice: the room never hears it.
	 */
	pinned = $state<string[]>([]);

	/**
	 * The order this device dragged the other faces into (Trevor, 2026-12-17: "allow dragging to
	 * rearrange players"), by speaker id; faces it never placed follow in the room's order.
	 */
	order = $state<string[]>([]);

	/** Pins `speaker`'s face first, after any pinned before, or unpins it. */
	pin(speaker: string, on: boolean): void {
		const others = this.pinned.filter((id) => id !== speaker);
		this.pinned = on ? [...others, speaker] : others;
	}
	/**
	 * Moves `speaker`'s face to where `onto`'s is, among the faces `shown` now: among the pinned
	 * when both are pinned, else among the rest.
	 */
	arrange(speaker: string, onto: string, shown: readonly string[]): void {
		if (this.pinned.includes(speaker) && this.pinned.includes(onto)) {
			this.pinned = moveOnto(this.pinned, speaker, onto);
		} else {
			this.order = moveOnto(
				shown.filter((id) => !this.pinned.includes(id)),
				speaker,
				onto
			);
		}
	}
	/** Cameras this phone reported this session (room-voice-moderation.ts counts each once). */
	reported = $state<string[]>([]);
	/** People whose camera picture shows mirrored (Mirror my camera), by speaker id. */
	mirrored = $state<string[]>([]);
	/**
	 * Keeps this device in the call through network changes, sleep and headsets coming and going,
	 * and holds the microphone and camera choice (call-keeper.svelte.ts).
	 */
	readonly keeper: CallKeeper;
	/** How this device joined, while it means to be in the call: rejoins join the same way. */
	#want: { listenOnly: boolean } | undefined;

	readonly #socket: VoiceSocket;
	readonly #release: () => void;
	/** The socket this call opened for itself (the test bench's), stopped with it. */
	#own: RoomSocket | undefined;
	#pc: RTCPeerConnection | undefined;
	/** What sends this device's microphone and camera, to take their tracks away when off. */
	#senders: Partial<Record<MediaKind, RTCRtpSender>> = {};
	#ice: RTCIceServer[] = [];
	/** Who each incoming `mid` belongs to, from the room's offers. */
	#incoming: Record<string, IncomingTrack> = {};
	/** One offer or answer at a time on the connection. */
	#chain: Promise<void> = Promise.resolve();
	readonly #role: 'host' | 'player';
	/** The room's code, for where its pictures load from. */
	readonly #code: string | undefined;
	/** Where this device's words go now (room-chat.ts chatScope). */
	#scope: string | undefined;

	/**
	 * The call of the room `socket` is open to, as the Storyteller (`host`) or a player: it rides
	 * that socket, so the device stays one member with one socket (room-socket.svelte.ts).
	 */
	constructor(socket: VoiceSocket, role: 'host' | 'player', code?: string) {
		this.#role = role;
		this.keeper = new CallKeeper(this);
		this.#code = code;
		this.#socket = socket;
		this.#release = socket.listenForVoice({
			receive: (message) => this.#receive(message),
			opened: () => this.#send({ type: 'voice-ready' })
		});
	}

	/** A call on a socket of its own, for the test bench (/spikes/voice). */
	static standalone(code: string, key: string, role: 'host' | 'player'): VoiceCall {
		const hello = { type: 'hello', role, key, protocol: ROOM_PROTOCOL, builtAt: buildInfo.builtAt };
		const socket = new RoomSocket(code, hello as ClientMessage, () => {});
		const call = new VoiceCall(socket, role, code);
		call.#own = socket;
		return call;
	}

	/** The room's voice messages share its socket; the room's own protocol doesn't list them. */
	#send(message: VoiceClientMessage | ModerationClientMessage): void {
		this.#socket.send(message as unknown as ClientMessage);
	}

	// Faces this device can't see now (Trevor, 2026-12-18: "I wanna reduce that"): the room
	// sends no camera of theirs (room-voice-pulls.ts `Unseen`), only their voice.
	#away = false;
	#offScreen: string[] = [];
	#unseenTimer: ReturnType<typeof setTimeout> | undefined;
	#unseenSent = '';

	/** The app went to the background, or came back: no cameras at all while away. */
	away(away: boolean): void {
		if (this.#away === away) return;
		this.#away = away;
		// Away at once; back after a moment, so a quick look elsewhere doesn't churn.
		this.#tellUnseen(away ? 0 : UNSEEN_MS);
	}

	/** `speaker`'s face scrolled into view here, or out of it. */
	seen(speaker: string, visible: boolean): void {
		const others = this.#offScreen.filter((id) => id !== speaker);
		this.#offScreen = visible ? others : [...others, speaker];
		this.#tellUnseen(UNSEEN_MS);
	}

	#tellUnseen(after: number): void {
		clearTimeout(this.#unseenTimer);
		this.#unseenTimer = setTimeout(() => {
			if (this.status !== 'in') return;
			const message: VoiceClientMessage = this.#away
				? { type: 'voice-unseen', all: true }
				: { type: 'voice-unseen', speakers: [...this.#offScreen].sort() };
			const said = JSON.stringify(message);
			if (said === this.#unseenSent) return;
			this.#unseenSent = said;
			this.#send(message);
		}, after);
	}

	/** Storyteller and player controls that change the voice room, sent as they are. */
	control(message: VoiceClientMessage): void {
		this.#send(message);
	}

	/** The Storyteller mutes, turns off the camera of, or takes out of the call `member` (or undoes it). */
	moderate(member: string, action: ModerationAction, on: boolean): void {
		this.#send({ type: 'voice-moderate', member, action, on });
	}

	/** Reports `member`'s camera to the Storyteller: once per phone, which the room enforces too. */
	reportCamera(member: string): void {
		if (!this.reported.includes(member)) this.reported = [...this.reported, member];
		this.#send({ type: 'voice-camera-report', member });
	}

	/** The Storyteller lets a reported camera stand. */
	allowCamera(member: string): void {
		this.#send({ type: 'voice-camera-allow', member });
	}

	move(room: string, member?: string): void {
		this.#send(member ? { type: 'voice-move', room, member } : { type: 'voice-move', room });
	}

	/** KeptCall: Mirror my camera changed; the others are told while this device is in the call. */
	mirrorChanged(mirrored: boolean): void {
		if (this.status === 'in' && this.local) this.#send({ type: 'voice-mirror', mirrored });
	}

	/** Shows `speaker`'s face big here, or none: everyone else stays small. */
	spotlight(speaker: string | undefined): void {
		this.spotlit = speaker;
		this.#send(speaker ? { type: 'voice-spotlight', speaker } : { type: 'voice-spotlight' });
	}

	/**
	 * Types `text` in room chat, to everyone who would hear this device speak now; `replyTo`
	 * answers that line.
	 */
	say(text: string, replyTo?: string): void {
		this.chatRefused = false;
		this.#send({ type: 'voice-chat', text, ...(replyTo && { replyTo }) });
	}

	/** Types `text` in the spectators' chat, to the spectators and the Storyteller. */
	sayToSpectators(text: string, replyTo?: string): void {
		this.spectatorChatRefused = false;
		this.#send({ type: 'voice-chat', text, channel: SPECTATORS, ...(replyTo && { replyTo }) });
	}

	/** Sends `text` privately to `to` alone. */
	message(to: string, text: string, replyTo?: string): void {
		this.privateRefused = false;
		this.#send({ type: 'voice-chat', text, to, ...(replyTo && { replyTo }) });
	}

	/** Changes this device's own line `id` to say `text`, for everyone who got it. */
	edit(id: string, text: string): void {
		this.changeRefused = false;
		this.#send({ type: 'voice-chat-edit', id, text });
	}

	/** Adds (`on`) or takes back a reaction to line `id`. */
	react(id: string, emoji: Reaction, on: boolean): void {
		this.changeRefused = false;
		this.#send({ type: 'voice-chat-react', id, emoji, on });
	}

	/** This device has read chat `id` up to `at`, its last line's time. */
	markRead(id: string, at: number): void {
		if ((this.chatRead[id] ?? 0) < at) this.chatRead = { ...this.chatRead, [id]: at };
	}

	/** Applies a change to whichever chat holds the line. */
	#change(step: (lines: readonly ChatLine[]) => readonly ChatLine[]): void {
		this.chat = step(this.chat) as ChatLine[];
		this.spectatorChat = step(this.spectatorChat) as ChatLine[];
		const chats: Record<string, ChatLine[]> = {};
		for (const [who, lines] of Object.entries(this.privateChats))
			chats[who] = step(lines) as ChatLine[];
		this.privateChats = chats;
	}

	setPhase(phase: VoicePhase): void {
		this.#send({ type: 'voice-phase', phase });
	}

	/**
	 * Joins the call (Trevor, 2026-12-17: no Join, being in the room is being in the call):
	 * asks for the microphone, and the camera when `camera`, then sends what is on. Either can
	 * be turned on later, as a camera's place is held even while it is off. Without a microphone
	 * (refused, or none) it listens only and says why, rather than asking again.
	 */
	async join({ mic, camera }: { mic: boolean; camera: boolean }): Promise<void> {
		if (this.status !== 'ready' || this.moderation.removed) return;
		this.status = 'joining';
		this.problem = undefined;
		// What the call doesn't carry starts off, and comes on with it.
		if (mic && !this.voiceOn) this.#offByRoom.push('audio');
		if (camera && !this.videoOn) this.#offByRoom.push('video');
		mic &&= this.voiceOn;
		camera &&= this.videoOn;
		this.muted = { audio: !mic, video: !camera };
		try {
			const pc = this.#connection();
			let stream: MediaStream | undefined;
			try {
				const opened = await openMedia({
					audio: true,
					video: camera,
					mic: this.keeper.deviceFor('audio'),
					camera: this.keeper.deviceFor('video')
				});
				if (opened.cameraProblem) {
					this.problem = problemText(opened.cameraProblem, ['video'], thisPlatform());
					this.muted = { ...this.muted, video: true };
				}
				stream = opened.stream;
			} catch (error) {
				if (!(error instanceof MediaOpenError)) throw error;
				this.problem = problemText(error.problem, error.kinds, thisPlatform());
			}
			this.#want = { listenOnly: !stream };
			if (!stream) {
				this.#send({ type: 'voice-join' });
				return;
			}
			await this.#publish(pc, stream);
		} catch (error) {
			this.#want = undefined;
			this.#closeConnection();
			this.status = 'failed';
			this.problem = error instanceof Error ? error.message : String(error);
		}
	}

	/** Whether the person means to be in the call (joined, not left), for the keeper. */
	get wanted(): boolean {
		return this.#want !== undefined;
	}

	get connectionState(): RTCPeerConnectionState | undefined {
		return this.#pc?.connectionState;
	}

	/**
	 * Joins again with a new connection and session, sending the same microphone and camera (or
	 * listening only): after a network change or sleep (call-keeper.svelte.ts). No new
	 * permission prompt while the tracks are still live.
	 */
	rejoin(): void {
		const want = this.#want;
		if (!want) return;
		const kept = this.local?.getTracks().every((t) => t.readyState === 'live')
			? this.local
			: undefined;
		const spotlit = this.spotlit;
		const pc = this.#connection(kept);
		// The room forgot this phone's big face with its old session: asked for again once joined.
		this.spotlit = spotlit;
		if (want.listenOnly) {
			this.#send({ type: 'voice-join' });
			return;
		}
		this.#queue(async () => {
			const stream =
				kept ??
				(
					await openMedia({
						audio: true,
						video: !this.muted.video,
						mic: this.keeper.deviceFor('audio'),
						camera: this.keeper.deviceFor('video')
					})
				).stream;
			if (pc === this.#pc) await this.#publish(pc, stream);
			// Another rejoin started meanwhile: let go of a microphone opened only for this one.
			else if (stream !== kept && stream !== this.local)
				for (const track of stream.getTracks()) track.stop();
		});
	}

	/**
	 * Sends `track` in place of the one of its kind (KeptCall: a headset came or went, or another
	 * device was picked), keeping it off if it was: an off one is held, never sent.
	 */
	async replaceTrack(track: MediaStreamTrack): Promise<void> {
		const kind = track.kind as MediaKind;
		const off = this.muted[kind];
		if (off && kind === 'video') {
			// An off camera stays let go, its light off: the new one opens when turned on.
			track.stop();
			return;
		}
		track.enabled = !off;
		await this.#senders[kind]?.replaceTrack(off ? null : track);
		const old = this.local?.getTracks().filter((t) => t.kind === kind) ?? [];
		for (const t of old) t.stop();
		const others = this.local?.getTracks().filter((t) => t.kind !== kind) ?? [];
		this.local = new MediaStream([...others, track]);
	}

	/**
	 * Publishes `stream` on `pc`: an offer to the room, which answers with `voice-joined`. A
	 * place for the camera is always sent, so it can be turned on later without a new offer;
	 * what is off sends nothing (its track taken away), and the room is told the camera is off.
	 */
	async #publish(pc: RTCPeerConnection, stream: MediaStream): Promise<void> {
		this.local = stream;
		this.camera = true;
		const [audio] = stream.getAudioTracks();
		const [video] = stream.getVideoTracks();
		if (video && this.muted.video) {
			video.stop();
			this.local = new MediaStream(stream.getAudioTracks());
		}
		const sentVideo = video && !this.muted.video ? video : undefined;
		if (audio) audio.enabled = !this.muted.audio;
		const width = sentVideo?.getSettings().width;
		const sent = [
			{
				kind: 'audio' as const,
				t: pc.addTransceiver(audio ?? 'audio', {
					direction: 'sendonly',
					sendEncodings: [{ maxBitrate: VOICE_BITRATE }]
				})
			},
			{
				kind: 'video' as const,
				t: pc.addTransceiver(sentVideo ?? 'video', {
					direction: 'sendonly',
					sendEncodings: PICTURES.map((picture) => ({
						rid: picture.rid,
						maxBitrate: picture.maxBitrate,
						maxFramerate: picture.fps,
						scaleResolutionDownBy: scaleTo(width ?? picture.width, picture.width)
					}))
				})
			}
		];
		this.#senders = { audio: sent[0].t.sender, video: sent[1].t.sender };
		if (this.muted.audio) await sent[0].t.sender.replaceTrack(null);
		await pc.setLocalDescription(await pc.createOffer());
		await gathered(pc);
		const tracks: LocalTrack[] = sent.map(({ kind, t }) => ({
			mid: t.mid ?? '',
			name: kind === 'audio' ? 'mic' : 'cam',
			kind
		}));
		this.#send({
			type: 'voice-join',
			sdp: pc.localDescription?.sdp ?? '',
			tracks,
			...(this.keeper.picked.mirror && { mirrored: true as const })
		});
		if (!sentVideo) this.#send({ type: 'voice-camera', on: false });
	}

	/**
	 * Turns this device's microphone or camera on or off, without leaving. One the Storyteller
	 * turned off stays off (the room sends it to nobody anyway).
	 */
	/** The Storyteller turned `kind` on or off for the call: off here too, and back on after. */
	#carry(kind: MediaKind, on: boolean): void {
		const was = kind === 'audio' ? this.voiceOn : this.videoOn;
		if (kind === 'audio') this.voiceOn = on;
		else this.videoOn = on;
		if (was === on || !this.local) return;
		if (!on && !this.muted[kind]) {
			this.#offByRoom.push(kind);
			this.mute(kind, true);
		} else if (on && this.#offByRoom.includes(kind)) {
			this.#offByRoom = this.#offByRoom.filter((off) => off !== kind);
			this.mute(kind, false);
		}
	}

	mute(kind: MediaKind, muted: boolean): void {
		const held = kind === 'audio' ? this.moderation.muted : this.moderation.cameraOff;
		const carried = kind === 'audio' ? this.voiceOn : this.videoOn;
		const off = muted || held === true || !carried;
		this.muted = { ...this.muted, [kind]: off };
		void this.#switch(kind, off).catch((error) => {
			this.problem = error instanceof Error ? error.message : String(error);
		});
	}

	/**
	 * Off sends nothing at all, not silence or black frames: the sender's track is taken away,
	 * and the camera is let go, its light off (Trevor, 2026-12-17: "being off for audio and video
	 * is enough to disable transmission?"). The room also stops sending an off camera, so the
	 * others see the picture. On asks for the camera again.
	 */
	async #switch(kind: MediaKind, off: boolean): Promise<void> {
		const sender = this.#senders[kind];
		const local = this.local;
		if (!local) return;
		if (kind === 'audio') {
			for (const track of local.getAudioTracks()) track.enabled = !off;
			await sender?.replaceTrack(off ? null : (local.getAudioTracks()[0] ?? null));
			return;
		}
		if (!this.camera || !sender) return;
		if (off) {
			await sender.replaceTrack(null);
			for (const track of local.getVideoTracks()) track.stop();
			this.local = new MediaStream(local.getAudioTracks());
		} else if (!local.getVideoTracks().length) {
			const track = await openTrack('video', this.keeper.deviceFor('video'));
			if (!track) return;
			// Turned off again while the camera was starting.
			if (this.muted.video || this.local !== local) return track.stop();
			await sender.replaceTrack(track);
			this.local = new MediaStream([...local.getAudioTracks(), track]);
		}
		this.#send({ type: 'voice-camera', on: !off });
	}

	/** Follows what the Storyteller did to this device. */
	#moderated(view: ModerationView): void {
		const before = this.moderation;
		this.moderation = view;
		if (view.muted && !before.muted) this.mute('audio', true);
		if (view.cameraOff && !before.cameraOff) this.mute('video', true);
		if (view.removed && !before.removed && this.#pc) {
			this.#closeConnection();
			this.status = 'ready';
		}
	}

	leave(): void {
		this.#want = undefined;
		this.keeper.left();
		this.#send({ type: 'voice-leave' });
		this.#closeConnection();
		this.status = 'ready';
	}

	/** Leaves the call, if in it, and stops hearing the room's voice messages. */
	stop(): void {
		this.#want = undefined;
		this.keeper.left();
		if (this.#pc || this.local) this.#send({ type: 'voice-leave' });
		this.#closeConnection();
		this.#release();
		this.#own?.stop();
	}

	/** Closes the connection; the microphone and camera too, unless `keep` is the stream to keep. */
	#closeConnection(keep?: MediaStream): void {
		this.#pc?.close();
		this.#pc = undefined;
		if (!keep) {
			for (const track of this.local?.getTracks() ?? []) track.stop();
			this.local = undefined;
			this.camera = false;
		}
		this.#senders = {};
		this.spotlit = undefined;
		this.remote = [];
		this.#incoming = {};
	}

	#connection(keep?: MediaStream): RTCPeerConnection {
		this.#closeConnection(keep);
		const pc = new RTCPeerConnection({ iceServers: this.#ice, bundlePolicy: 'max-bundle' });
		pc.addEventListener('track', (event) => {
			if (pc !== this.#pc) return;
			const mid = event.transceiver.mid;
			const incoming = mid ? this.#incoming[mid] : undefined;
			if (!mid || !incoming) return;
			const media: RemoteMedia = {
				mid,
				speaker: incoming.speaker,
				kind: event.track.kind as MediaKind,
				stream: new MediaStream([event.track])
			};
			this.remote = [...this.remote.filter((r) => r.mid !== mid), media];
		});
		pc.addEventListener('connectionstatechange', () => {
			if (pc !== this.#pc) return;
			// The SFU adds others' tracks to this connection only once it is up.
			if (pc.connectionState === 'connected') this.#send({ type: 'voice-connected' });
			// A drop joins again (call-keeper.svelte.ts) rather than ending the call.
			this.keeper.signal({ type: 'connection', state: pc.connectionState });
		});
		this.#pc = pc;
		return pc;
	}

	/** Forgets room chat when this device's words start going somewhere else. */
	#rescope(view: VoiceView | undefined): void {
		const storytellerCalls = this.#role === 'host' && (view?.call?.length ?? 0) > 0;
		const scope = !view ? undefined : view.called || storytellerCalls ? CALL : view.here;
		if (scope === this.#scope) return;
		this.#scope = scope;
		if (view?.communication.chatOnMove !== 'keep') this.chat = [];
	}

	#queue(step: () => Promise<void>): void {
		this.#chain = this.#chain.then(step).catch((error) => {
			this.problem = error instanceof Error ? error.message : String(error);
		});
	}

	#receive(raw: ServerMessage): void {
		const message = raw as unknown as VoiceServerMessage | ModerationServerMessage;
		switch (message.type) {
			case 'voice-moderation':
				this.#moderated(message.view);
				return;
			case 'voice-unavailable':
				this.status = 'unavailable';
				this.problem = UNAVAILABLE[message.reason];
				// The room turned down a join or a rejoin (voice off, call full, allowance used up):
				// stop trying until the call is open to this device again.
				if (this.#want) {
					this.#want = undefined;
					this.#closeConnection();
					this.keeper.left();
				}
				return;
			case 'voice-cameras-off':
				this.problem = 'Cameras are off for now: this month’s video allowance is nearly used up.';
				return;
			case 'voice-ice':
				this.#ice = message.iceServers;
				if (this.status === 'connecting') this.status = 'ready';
				// Sent after every (re)connect of the room socket: the room forgot this device's session.
				this.keeper.signal({ type: 'socket-back' });
				return;
			case 'voice-view':
				// The Storyteller ended the call: out of it, ready to be in it again when it restarts.
				if (!message.on && this.on && (this.#pc || this.local)) {
					this.#want = undefined;
					this.#offByRoom = [];
					this.keeper.left();
					this.#closeConnection();
					this.status = 'ready';
				}
				// Started again after the room turned this device down while it was off: in again.
				if (message.on && this.status === 'unavailable' && this.#ice.length) {
					this.status = 'ready';
					this.problem = undefined;
				}
				this.on = message.on;
				this.view = message.view;
				this.names = message.names;
				this.you = message.you;
				this.pictures = Object.fromEntries(
					Object.entries(message.pictures ?? {}).map(([speaker, hash]) => [
						speaker,
						this.#code ? roomImagePath(this.#code, hash) : ''
					])
				);
				this.seats = message.seats ?? {};
				this.#carry('audio', message.on && !message.noVoice);
				this.#carry('video', message.on && !message.noVideo);
				this.canChat = message.chat === true;
				this.canSpectatorChat = message.spectatorChat === true;
				if (!this.canSpectatorChat) this.spectatorChat = [];
				this.privateTo = message.privateTo ?? [];
				this.#rescope(message.view);
				return;
			case 'voice-chat': {
				const line = message.message;
				const partner = this.you && privatePartner(line, this.you);
				if (partner)
					this.privateChats = {
						...this.privateChats,
						[partner]: addLine(this.privateChats[partner] ?? [], line, CHAT_KEPT)
					};
				else if (line.scope === SPECTATORS)
					this.spectatorChat = addLine(this.spectatorChat, line, CHAT_KEPT);
				else this.chat = addLine(this.chat, line, CHAT_KEPT);
				return;
			}
			case 'voice-chat-edit':
				this.#change((lines) => editLine(lines, message.id, message.text, message.at));
				return;
			case 'voice-chat-react':
				this.#change((lines) =>
					reactLine(lines, message.id, message.from, message.emoji, message.on)
				);
				return;
			case 'voice-joined':
				this.#queue(async () => {
					if (message.sdp)
						await this.#pc?.setRemoteDescription({
							type: 'answer',
							sdp: withOpusDtx(message.sdp)
						});
					this.status = 'in';
					this.keeper.joined();
					// After a rejoin: the face this phone showed big stays big, and unseen ones unsent.
					if (this.spotlit) this.#send({ type: 'voice-spotlight', speaker: this.spotlit });
					this.#unseenSent = '';
					this.#tellUnseen(0);
				});
				return;
			case 'voice-offer':
				this.#queue(async () => {
					const pc = this.#pc;
					if (!pc) return;
					for (const track of message.tracks) this.#incoming[track.mid] = track;
					await pc.setRemoteDescription({ type: 'offer', sdp: withOpusDtx(message.sdp) });
					await pc.setLocalDescription(await pc.createAnswer());
					await gathered(pc);
					this.#send({ type: 'voice-answer', sdp: pc.localDescription?.sdp ?? '' });
				});
				return;
			case 'voice-history':
				this.moves = message.moves;
				return;
			case 'voice-mirrors':
				this.mirrored = message.speakers;
				return;
			case 'voice-closed':
				this.remote = this.remote.filter((r) => !message.mids.includes(r.mid));
				for (const mid of message.mids) delete this.#incoming[mid];
				return;
			case 'voice-error':
				if (message.reason === 'voice-chat') {
					this.chatRefused = true;
					return;
				}
				if (message.reason === 'voice-chat-spectators') {
					this.spectatorChatRefused = true;
					return;
				}
				if (message.reason === 'voice-chat-private') {
					this.privateRefused = true;
					return;
				}
				if (message.reason === 'voice-chat-change') {
					this.changeRefused = true;
					return;
				}
				this.problem = `The room could not do that (${message.reason}).`;
				return;
		}
	}
}
