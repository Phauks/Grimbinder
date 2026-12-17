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
import { CALL, SPECTATORS, type ChatMessage } from '#lib/core/sync/room-chat.ts';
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

export class VoiceCall {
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
	chat = $state<ChatMessage[]>([]);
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
	spectatorChat = $state<ChatMessage[]>([]);
	/** This device reads and types in the spectators' chat (a spectator or the Storyteller). */
	canSpectatorChat = $state(false);
	/** The spectators' chat's last message didn't go. */
	spectatorChatRefused = $state(false);
	/** The one face this device shows big, by speaker id: its camera's large picture comes here. */
	spotlit = $state<string>();
	/** Cameras this phone reported this session (room-voice-moderation.ts counts each once). */
	reported = $state<string[]>([]);

	readonly #socket: VoiceSocket;
	readonly #release: () => void;
	/** The socket this call opened for itself (the test bench's), stopped with it. */
	#own: RoomSocket | undefined;
	#pc: RTCPeerConnection | undefined;
	#ice: RTCIceServer[] = [];
	/** Who each incoming `mid` belongs to, from the room's offers. */
	#incoming: Record<string, IncomingTrack> = {};
	/** One offer or answer at a time on the connection. */
	#chain: Promise<void> = Promise.resolve();
	readonly #role: 'host' | 'player';
	/** Where this device's words go now (room-chat.ts chatScope). */
	#scope: string | undefined;

	/**
	 * The call of the room `socket` is open to, as the Storyteller (`host`) or a player: it rides
	 * that socket, so the device stays one member with one socket (room-socket.svelte.ts).
	 */
	constructor(socket: VoiceSocket, role: 'host' | 'player') {
		this.#role = role;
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
		const call = new VoiceCall(socket, role);
		call.#own = socket;
		return call;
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

	/** Shows `speaker`'s face big here, or none: everyone else stays small. */
	spotlight(speaker: string | undefined): void {
		this.spotlit = speaker;
		this.#send(speaker ? { type: 'voice-spotlight', speaker } : { type: 'voice-spotlight' });
	}

	/** Types `text` in room chat, to everyone who would hear this device speak now. */
	say(text: string): void {
		this.chatRefused = false;
		this.#send({ type: 'voice-chat', text });
	}

	/** Types `text` in the spectators' chat, to the spectators and the Storyteller. */
	sayToSpectators(text: string): void {
		this.spectatorChatRefused = false;
		this.#send({ type: 'voice-chat', text, channel: SPECTATORS });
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
		this.muted = { audio: false, video: false };
		try {
			const pc = this.#connection();
			if (listenOnly) {
				this.#send({ type: 'voice-join' });
				return;
			}
			const stream = await navigator.mediaDevices.getUserMedia({
				audio: true,
				video: video && {
					width: { ideal: PICTURES[0].width },
					height: { ideal: PICTURES[0].height },
					frameRate: { ideal: CAMERA_FPS, max: CAMERA_FPS }
				}
			});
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
			this.#send({ type: 'voice-join', sdp: pc.localDescription?.sdp ?? '', tracks });
		} catch (error) {
			this.status = 'failed';
			this.problem = error instanceof Error ? error.message : String(error);
		}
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
		if (view.removed && !before.removed && this.#pc) {
			this.#closeConnection();
			this.status = 'ready';
		}
	}

	leave(): void {
		this.#send({ type: 'voice-leave' });
		this.#closeConnection();
		this.status = 'ready';
	}

	/** Leaves the call, if in it, and stops hearing the room's voice messages. */
	stop(): void {
		if (this.#pc || this.local) this.#send({ type: 'voice-leave' });
		this.#closeConnection();
		this.#release();
		this.#own?.stop();
	}

	#closeConnection(): void {
		this.#pc?.close();
		this.#pc = undefined;
		for (const track of this.local?.getTracks() ?? []) track.stop();
		this.local = undefined;
		this.spotlit = undefined;
		this.remote = [];
		this.#incoming = {};
	}

	#connection(): RTCPeerConnection {
		this.#closeConnection();
		const pc = new RTCPeerConnection({ iceServers: this.#ice, bundlePolicy: 'max-bundle' });
		pc.addEventListener('track', (event) => {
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
			// The SFU adds others' tracks to this connection only once it is up.
			if (pc.connectionState === 'connected') this.#send({ type: 'voice-connected' });
			if (pc.connectionState === 'failed') {
				this.status = 'failed';
				this.problem = 'The connection to the call failed.';
			}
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
		this.chat = [];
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
				return;
			case 'voice-cameras-off':
				this.problem = 'Cameras are off for now: this month’s video allowance is nearly used up.';
				return;
			case 'voice-ice':
				this.#ice = message.iceServers;
				if (this.status === 'connecting') this.status = 'ready';
				return;
			case 'voice-view':
				this.on = message.on;
				this.view = message.view;
				this.names = message.names;
				this.canChat = message.chat === true;
				this.canSpectatorChat = message.spectatorChat === true;
				if (!this.canSpectatorChat) this.spectatorChat = [];
				this.#rescope(message.view);
				return;
			case 'voice-chat':
				if (message.message.scope === SPECTATORS)
					this.spectatorChat = [...this.spectatorChat, message.message].slice(-CHAT_KEPT);
				else this.chat = [...this.chat, message.message].slice(-CHAT_KEPT);
				return;
			case 'voice-joined':
				this.#queue(async () => {
					if (message.sdp)
						await this.#pc?.setRemoteDescription({ type: 'answer', sdp: message.sdp });
					this.status = 'in';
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
				this.problem = `The room could not do that (${message.reason}).`;
				return;
		}
	}
}
