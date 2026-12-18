/**
 * This device in its room's voice and video call (spike for online play, see
 * core/sync/room-voice.ts). One RTCPeerConnection to Cloudflare's Realtime SFU: it sends this
 * device's microphone and camera, and receives the tracks the room offers it. The room decides
 * what arrives; this side only answers its offers, so it can't pick who to hear.
 */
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
import type { MediaKind, VoicePhase, VoiceView } from '#lib/core/sync/room-voice.ts';
import type { VoiceMove } from '#lib/core/sync/room-voice-moves.ts';
import { RoomSocket } from '#lib/features/room/room-socket.svelte.ts';
import { CallKeeper, type KeptCall } from './call-keeper.svelte.ts';
import { MediaOpenError, openMedia, problemText, thisPlatform } from './call-media.ts';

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
 * Each camera sends two pictures at 15 frames a second (room-voice-pulls.ts LAYERS): a small one,
 * 320 by 240, for every tile, so each phone decodes about a quarter of what 640 by 480 costs
 * (Trevor, 2026-12-17: low memory); and a large one, 640 by 480, sent on only to a phone that
 * spotlights that face. A camera that gives more is scaled down before sending.
 */
const CAMERA_FPS = 15;
const PICTURES = [
	{ rid: LAYERS.large, width: 640, height: 480, maxBitrate: 500_000 },
	{ rid: LAYERS.small, width: 320, height: 240, maxBitrate: 250_000 }
] as const;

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
	names = $state<Record<string, string>>({});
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
	 * Keeps this device in the call through network changes, sleep and headsets coming and going,
	 * and holds the microphone and camera choice (call-keeper.svelte.ts).
	 */
	readonly keeper: CallKeeper;
	/** How the person joined, while they mean to be in the call: rejoins join the same way. */
	#want: { video: boolean; listenOnly: boolean } | undefined;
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
	/** This device's own speaker id, once the room has said. */
	me = $state<string>();
	/** The one face this device shows big, by speaker id: its camera's large picture comes here. */
	spotlit = $state<string>();
	/** Cameras this phone reported this session (room-voice-moderation.ts counts each once). */
	reported = $state<string[]>([]);
	/** People whose camera picture shows mirrored (Mirror my camera), by speaker id. */
	mirrored = $state<string[]>([]);

	readonly #socket: RoomSocket;
	#pc: RTCPeerConnection | undefined;
	#ice: RTCIceServer[] = [];
	/** Who each incoming `mid` belongs to, from the room's offers. */
	#incoming: Record<string, IncomingTrack> = {};
	/** One offer or answer at a time on the connection. */
	#chain: Promise<void> = Promise.resolve();
	readonly #role: 'host' | 'player';
	/** Where this device's words go now (room-chat.ts chatScope). */
	#scope: string | undefined;

	/** Joins room `code` with `key`, as the Storyteller (`host`) or a player. */
	constructor(code: string, key: string, role: 'host' | 'player') {
		this.#role = role;
		this.keeper = new CallKeeper(this);
		const hello = { type: 'hello', role, key, protocol: ROOM_PROTOCOL, builtAt: buildInfo.builtAt };
		this.#socket = new RoomSocket(
			code,
			hello as ClientMessage,
			(message) => this.#receive(message),
			() => this.#send({ type: 'voice-ready' })
		);
	}

	/** The room's voice messages share its socket; the room's own protocol doesn't list them. */
	#send(message: VoiceClientMessage | ModerationClientMessage): void {
		this.#socket.send(message as unknown as ClientMessage);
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
	 * Joins the call: with the microphone, the camera too when `video`, or listening only when
	 * `listenOnly` (no microphone asked for).
	 */
	async join(video: boolean, listenOnly = false): Promise<void> {
		if (this.status !== 'ready' || this.moderation.removed) return;
		this.status = 'joining';
		this.problem = undefined;
		this.#want = { video, listenOnly };
		try {
			const pc = this.#connection();
			if (listenOnly) {
				this.#send({ type: 'voice-join' });
				return;
			}
			const opened = await openMedia({
				audio: true,
				video,
				mic: this.keeper.deviceFor('audio'),
				camera: this.keeper.deviceFor('video')
			});
			if (opened.cameraProblem)
				this.problem = problemText(opened.cameraProblem, ['video'], thisPlatform());
			await this.#publish(pc, opened.stream);
		} catch (error) {
			this.#want = undefined;
			this.#closeConnection();
			if (error instanceof MediaOpenError) {
				// Nothing was joined: the person can fix it and join again, or listen only.
				this.status = 'ready';
				this.problem = problemText(error.problem, error.kinds, thisPlatform());
				return;
			}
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
		// Out of the call: no way back in until the Storyteller lets them.
		if (!want || this.moderation.removed) return;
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
						video: want.video,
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

	/** Sends `track` in place of the one of its kind, keeping the person's mute (KeptCall). */
	async replaceTrack(track: MediaStreamTrack): Promise<void> {
		const kind = track.kind as MediaKind;
		track.enabled = !this.muted[kind];
		// A sending transceiver's receiver track has the same kind, even once the sent track ended.
		const sending = this.#pc
			?.getTransceivers()
			.find((t) => t.direction === 'sendonly' && t.receiver.track.kind === kind);
		if (sending) await sending.sender.replaceTrack(track);
		const old = this.local?.getTracks().filter((t) => t.kind === kind) ?? [];
		for (const t of old) t.stop();
		const others = this.local?.getTracks().filter((t) => t.kind !== kind) ?? [];
		this.local = new MediaStream([...others, track]);
	}

	/** Publishes `stream`'s tracks on `pc`: an offer to the room, which answers with `voice-joined`. */
	async #publish(pc: RTCPeerConnection, stream: MediaStream): Promise<void> {
		for (const track of stream.getTracks()) track.enabled = !this.muted[track.kind as MediaKind];
		this.local = stream;
		const transceivers = stream.getTracks().map((track) => ({
			track,
			t: pc.addTransceiver(track, {
				direction: 'sendonly',
				sendEncodings:
					track.kind === 'video'
						? PICTURES.map((picture) => ({
								rid: picture.rid,
								maxBitrate: picture.maxBitrate,
								maxFramerate: CAMERA_FPS,
								scaleResolutionDownBy: scaleTo(track.getSettings().width, picture.width)
							}))
						: undefined
			})
		}));
		await pc.setLocalDescription(await pc.createOffer());
		await gathered(pc);
		const tracks: LocalTrack[] = transceivers.map(({ track, t }) => ({
			mid: t.mid ?? '',
			name: track.kind === 'audio' ? 'mic' : 'cam',
			kind: track.kind as MediaKind
		}));
		this.#send({
			type: 'voice-join',
			sdp: pc.localDescription?.sdp ?? '',
			tracks,
			...(this.keeper.picked.mirror && { mirrored: true as const })
		});
	}

	/**
	 * Turns this device's microphone or camera on or off, without leaving. One the Storyteller
	 * turned off stays off (the room sends it to nobody anyway).
	 */
	mute(kind: MediaKind, muted: boolean): void {
		const held = kind === 'audio' ? this.moderation.muted : this.moderation.cameraOff;
		const off = muted || held === true;
		for (const track of this.local?.getTracks() ?? [])
			if (track.kind === kind) track.enabled = !off;
		this.muted = { ...this.muted, [kind]: off };
	}

	/** Follows what the Storyteller did to this device. */
	#moderated(view: ModerationView): void {
		const before = this.moderation;
		this.moderation = view;
		if (view.muted && !before.muted) this.mute('audio', true);
		if (view.cameraOff && !before.cameraOff) this.mute('video', true);
		if (view.removed && !before.removed) {
			// Out of the call: the keeper stops rejoining too, until the person joins again.
			this.#want = undefined;
			this.keeper.left();
			if (this.#pc) {
				this.#closeConnection();
				this.status = 'ready';
			}
		}
	}

	leave(): void {
		this.#want = undefined;
		this.keeper.left();
		this.#send({ type: 'voice-leave' });
		this.#closeConnection();
		this.status = 'ready';
	}

	stop(): void {
		this.#want = undefined;
		this.keeper.left();
		this.#closeConnection();
		this.#socket.stop();
	}

	/** Closes the connection; the microphone and camera too, unless `keep` is the stream to keep. */
	#closeConnection(keep?: MediaStream): void {
		this.#pc?.close();
		this.#pc = undefined;
		if (!keep) {
			for (const track of this.local?.getTracks() ?? []) track.stop();
			this.local = undefined;
		}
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

	/** Forgets room chat when this device's words start going somewhere else, unless the game's
	 * rules keep it. */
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
				// stop trying until the person joins again.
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
				this.on = message.on;
				this.view = message.view;
				this.names = message.names;
				this.canChat = message.chat === true;
				this.canSpectatorChat = message.spectatorChat === true;
				if (!this.canSpectatorChat) this.spectatorChat = [];
				this.privateTo = message.privateTo ?? [];
				this.me = message.me;
				this.#rescope(message.view);
				return;
			case 'voice-chat': {
				const line = message.message;
				const partner = this.me && privatePartner(line, this.me);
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
						await this.#pc?.setRemoteDescription({ type: 'answer', sdp: message.sdp });
					this.status = 'in';
					this.keeper.joined();
					// After a rejoin: the face this phone showed big stays big.
					if (this.spotlit) this.#send({ type: 'voice-spotlight', speaker: this.spotlit });
				});
				return;
			case 'voice-offer':
				this.#queue(async () => {
					const pc = this.#pc;
					if (!pc) return;
					for (const track of message.tracks) this.#incoming[track.mid] = track;
					await pc.setRemoteDescription({ type: 'offer', sdp: message.sdp });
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
