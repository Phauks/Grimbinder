/**
 * This device in its room's voice and video call (spike for online play, see
 * core/sync/room-voice.ts). One RTCPeerConnection to Cloudflare's Realtime SFU: it sends this
 * device's microphone and camera, and receives the tracks the room offers it. The room decides
 * what arrives; this side only answers its offers, so it can't pick who to hear.
 */
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room.ts';
import {
	FULL_OFFER,
	type IncomingTrack,
	type VoiceClientMessage,
	type VoiceServerMessage
} from '#lib/core/sync/room-voice-protocol.ts';
import { SCREEN } from '#lib/core/sync/room-voice-pulls.ts';
import { discordLink } from '#lib/core/sync/call-link.ts';
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import { CallNotices } from './call-notices.svelte.ts';
import type {
	ModerationAction,
	ModerationClientMessage,
	ModerationServerMessage,
	ModerationView
} from '#lib/core/sync/room-voice-moderation.ts';
import {
	arrived,
	closedTracks,
	NO_TRACKS,
	playing,
	type RemoteTrack,
	type RemoteTracks
} from '#lib/core/sync/remote-tracks.ts';
import { withOpusDtx } from '#lib/core/sync/opus-dtx.ts';
import type { MediaKind, VoicePhase, VoiceView } from '#lib/core/sync/room-voice.ts';
import type { StreamClientMessage, StreamStatus } from '#lib/core/stream/stream-protocol.ts';
import type { RoomSocket } from '#lib/features/room/room-socket.svelte.ts';
import { roomImagePaths } from '#lib/core/sync/room-images.ts';
import { CallKeeper, type KeptCall } from './call-keeper.svelte.ts';
import {
	CAMERAS_OFF,
	gathered,
	MediaOpenError,
	NO_CAMERAS,
	openTrack,
	problemText,
	thisPlatform,
	UNAVAILABLE
} from './call-media.ts';
import { withoutStoryteller, withStoryteller } from './call-faces.ts';
import { CallRoute } from './call-route.svelte.ts';
import { CallWatch } from './call-watch.svelte.ts';
import { CallCaptions } from './call-captions.svelte.ts';
import { CallReactions } from './call-reactions.svelte.ts';
import { CallScreen } from './call-screen.svelte.ts';
import { SentVoice } from './sent-voice.svelte.ts';
import { PlacedFaces } from './placed-faces.svelte.ts';
import { UnseenFaces } from './unseen-faces.ts';
import { camerasHere, sendMedia, stopCopies, type Senders } from './send-media.ts';
import { callSettings } from './call-settings.svelte.ts';
import { SentCamera } from './sent-camera.ts';

/** What the call needs of a room socket. */
export type VoiceSocket = Pick<RoomSocket, 'send' | 'listenForVoice'>;

export type VoiceStatus = 'connecting' | 'ready' | 'joining' | 'in' | 'unavailable' | 'failed';

/** Another person's audio or video arriving here. */
export interface RemoteMedia extends RemoteTrack {
	stream: MediaStream;
}

export class VoiceCall extends CallNotices implements KeptCall {
	status = $state<VoiceStatus>('connecting');
	/** Why voice can't be used here, when `status` is `unavailable` or `failed`. */
	problem = $state<string>();
	/** The call (its voice or video) is on; false until the Storyteller starts it, and while only chat is. */
	on = $state(false);
	/** Where the room talks instead, on Discord (core/sync/call-link.ts); none while its call is here. */
	discord = $state<`https://${string}`>();
	view = $state<VoiceView>();
	/**
	 * The call carries voice, and video (Trevor, 2026-12-17: "a game can have one but not the
	 * other"): the Storyteller's Voice and Video switches. One that is off is off on every phone,
	 * and on a spectator's while the game doesn't let spectators send it.
	 */
	voiceOn = $state(true);
	videoOn = $state(true);
	/**
	 * The Voice and Video switches as they are set for the room, whatever this device may send:
	 * a spectator who only listens still sees them on (CallSwitch).
	 */
	room = $state({ voice: false, video: false });
	/** This month's data is nearly used up (voice-limits.ts), so no phone's camera is on. */
	camerasOff = $state(false);
	/** The game has Pro (core/sync/room-pro.ts): a face shown big comes in HD. */
	pro = $state(false);
	/** What the room (either of these) turned off here, to turn on again when it is back on. */
	#offByRoom: MediaKind[] = [];
	names = $state<Record<string, string>>({});
	/** Each speaker's picture, where to load it, when they have one: shown while their camera is off. */
	pictures = $state<Record<string, string>>({});
	/** Each seated speaker's seat, as the room last said. */
	seats = $state<Record<string, string>>({});
	/** This device's own speaker id, from the room: its face shows its own name and picture. */
	you = $state<string>();
	/** The room has no Storyteller in its call, so none of its lists or chats name one. */
	noStoryteller = false;
	/** This device sends in the call (it has a microphone), so its camera can be turned on and off. */
	camera = $state(false);
	/** This browser can send and show cameras (send-media.ts); one that can't has voice only. */
	readonly cameras = camerasHere();
	/** Who is talking now, by speaker id (CallAudio measures it): their face lights up. */
	speaking = $state<readonly string[]>([]);
	#tracks = $state.raw<RemoteTracks<RemoteMedia>>(NO_TRACKS);
	local = $state<MediaStream>();
	muted = $state<Record<MediaKind, boolean>>({ audio: false, video: false });
	/**
	 * What the Storyteller did in the call (room-voice-moderation.ts): to this device, or to
	 * everyone and the camera reports when this is the Storyteller's.
	 */
	moderation = $state<ModerationView>({});
	/** The one face this device shows big, by speaker id: its camera's large picture comes here. */
	spotlit = $state<string>();
	/** Which faces this device keeps first, and where it dragged the others. */
	readonly placed = new PlacedFaces();

	/**
	 * This device's own yes to being recorded, on its own socket: a player who also hosts the room
	 * (a party game) says it as their seat, never as the host's switches (record-rules.ts chooseOwn).
	 */
	chooseRecording(voice: boolean, camera: boolean, adult: boolean): void {
		this.#send({ type: 'voice-record-me', voice, camera, adult });
	}

	/** The quick emoji people sent just now, on their faces and seats. */
	readonly reactions = new CallReactions();

	/** Sends a quick emoji: the room shows it to whoever sees this person now, this device too. */
	reactAloud(emoji: Reaction): void {
		this.#send({ type: 'voice-react', emoji });
	}

	/** The screen someone shares in the call, or this device does. */
	readonly screen: CallScreen;

	/** There is something to press: a microphone and camera (off for now in a waiting room), or Discord. */
	get reachable(): boolean {
		return this.on || !!this.discord || this.waitingRoom;
	}

	/** The others' voices and cameras this device has now. */
	get remote(): readonly RemoteMedia[] {
		return this.#tracks.shown;
	}

	/** Cameras this phone reported this session (room-voice-moderation.ts counts each once). */
	reported = $state<string[]>([]);
	/** Captions of what this device hears (call-captions.svelte.ts). */
	readonly captions: CallCaptions;
	/**
	 * Keeps this device in the call through network changes, sleep and headsets coming and going,
	 * and holds the microphone and camera choice (call-keeper.svelte.ts).
	 */
	readonly keeper: CallKeeper;
	/** How this device joined, while it means to be in the call: rejoins join the same way. */
	#want: { listenOnly: boolean } | undefined;
	#hushed = false;
	/** Between two screens (held-call.ts): nothing said is sent until the next one picks it up. */
	#paused = false;
	/** Runs once the call has stopped for good. */
	onStop: (() => void) | undefined;
	/** This device's voice as it is sent, its noise removed. */
	readonly voice = new SentVoice(this, () => this.#senders.audio);
	/** This device's camera as it is sent: small, and large while someone shows it big. */
	readonly #picture = new SentCamera(
		this,
		() => this.#senders.video,
		() => this.#send({ type: 'voice-large' }),
		(on) => this.status === 'in' && this.#send({ type: 'voice-camera', on })
	);

	/** What carries the call, and how this device connects to it. */
	readonly route: CallRoute;
	readonly #socket: VoiceSocket;
	readonly #release: () => void;
	#pc: RTCPeerConnection | undefined;
	/** What sends this device's microphone and camera, to take their tracks away when off. */
	#senders: Senders = { audio: [], video: [] };
	/** Who each incoming `mid` belongs to, from the room's offers. */
	#incoming: Record<string, IncomingTrack> = {};
	/** One offer or answer at a time on the connection. */
	#chain: Promise<void> = Promise.resolve();
	readonly #role: 'host' | 'player';
	#switches: VoiceSocket;
	/** The room's code, for where its pictures load from. */
	readonly code: string | undefined;

	/**
	 * The call of the room `socket` is open to, as the Storyteller (`host`) or a player: it rides
	 * that socket, so the device stays one member with one socket (room-socket.svelte.ts). A
	 * device that opened its room and plays in it too (a party game) has two: it talks as the
	 * player, and turns the call on and off as the room's host, over `switches`.
	 */
	constructor(
		socket: VoiceSocket,
		role: 'host' | 'player',
		code?: string,
		switches: VoiceSocket = socket
	) {
		super();
		this.#switches = switches;
		this.#role = role;
		const control = role === 'host' || switches !== socket ? this.control.bind(this) : undefined;
		this.screen = new CallScreen({ send: this.#send.bind(this), control, unseen: this.unseen });
		this.keeper = new CallKeeper(this);
		this.code = code;
		this.route = new CallRoute(code, () => role === 'host' || this.#switches !== socket);
		this.captions = new CallCaptions(
			(message) => this.#send(message),
			code,
			() => this.names
		);
		this.#socket = socket;
		this.#release = socket.listenForVoice({
			receive: (message) => this.#receive(message),
			opened: () => this.#send({ type: 'voice-ready' }),
			stopping: () => this.stop()
		});
	}

	/** CallChat: a chat message goes to the room on the call's socket. */
	protected sendChat(message: VoiceClientMessage): boolean {
		return this.#send(message);
	}

	/** This person's own choice about the stream: from who they are in the call, not the room's host. */
	streamOwn(message: StreamClientMessage): void {
		this.#send(message);
	}

	/** The room's voice messages share its socket; the room's own protocol doesn't list them. */
	#send(message: VoiceClientMessage | ModerationClientMessage | StreamClientMessage): boolean {
		const locked = message.type === 'voice-join' && this.route.lock && { locked: true };
		return this.#socket.send({ ...message, ...locked } as unknown as ClientMessage);
	}

	/** What sends this device's camera, for own-picture.ts to slow while its owner is quiet. */
	get cameraSender(): RTCRtpSender | undefined {
		return this.status === 'in' && !this.muted.video ? this.#senders.video[0] : undefined;
	}

	/** Faces this device can't see now, so gets no camera of. */
	readonly unseen = new UnseenFaces(
		(message) => this.#send(message),
		() => this.status === 'in',
		this.cameras
	);

	/** Goes without pictures while this device's connection is too slow for them. */
	readonly watch = new CallWatch({
		connection: () => (this.status === 'in' ? this.#pc : undefined),
		using: () => [
			...this.#picture.using,
			...(this.remote.some((media) => media.kind === 'video') ? (['others'] as const) : [])
		],
		camera: (on) => {
			if (on && !this.canShow) this.#offByRoom.push('video');
			else this.mute('video', !on, false);
		},
		others: (on) => this.unseen.slow(!on),
		tell: (message) => this.#send(message)
	});

	/** Storyteller and player controls that change the voice room, sent as they are. */
	control(message: VoiceClientMessage | ModerationClientMessage | StreamClientMessage): void {
		this.#switches.send(message as unknown as ClientMessage);
	}

	/** The Storyteller mutes, turns off the camera of, or takes out of the call `member` (or undoes it). */
	moderate(member: string, action: ModerationAction, on: boolean): void {
		this.#switches.send({ type: 'voice-moderate', member, action, on } as unknown as ClientMessage);
	}

	/** Reports `member`'s camera to the Storyteller: once per phone, which the room enforces too. */
	reportCamera(member: string): void {
		if (!this.reported.includes(member)) this.reported = [...this.reported, member];
		this.#send({ type: 'voice-camera-report', member });
	}

	/** The Storyteller lets a reported camera, or `screen`, stand. */
	allowCamera(member: string, screen?: true): void {
		this.#send({ type: 'voice-camera-allow', member, ...(screen && { screen }) });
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
		if (this.status !== 'ready' || this.moderation.removed || this.route.asks) return;
		this.status = 'joining';
		this.problem = undefined;
		// What the call doesn't carry starts off, and comes on with it.
		this.#offByRoom = [];
		if (mic && !this.canTalk) this.#offByRoom.push('audio');
		if (camera && !this.canShow) this.#offByRoom.push('video');
		mic &&= this.canTalk;
		camera &&= this.canShow;
		this.muted = { audio: !mic, video: !camera };
		if (!this.cameras && this.videoOn) this.problem = NO_CAMERAS;
		try {
			const pc = this.#connection();
			// Listening only: it isn't asked for a microphone.
			if (!this.maySend) {
				this.#want = { listenOnly: true };
				this.#send({ type: 'voice-join' });
				return;
			}
			let stream: MediaStream | undefined;
			try {
				const opened = await this.keeper.open(camera);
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

	/** Whether this device may send voice or video; a spectator may not in most games. */
	get maySend(): boolean {
		return this.voiceOn || this.videoOn;
	}

	/** Whether the person means to be in the call (joined, not left), for the keeper. */
	get wanted(): boolean {
		return this.#want !== undefined;
	}

	get connectionState(): RTCPeerConnectionState | undefined {
		return this.#pc?.connectionState;
	}

	/** The browser's counts of this call's connection, while there is one. */
	stats(): Promise<RTCStatsReport> | undefined {
		return this.#pc?.getStats();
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
			const stream = kept ?? (await this.keeper.open(!this.muted.video)).stream;
			if (pc === this.#pc) await this.#publish(pc, stream);
			// Another rejoin started meanwhile: let go of a microphone opened only for this one.
			else if (stream !== kept && stream !== this.local)
				for (const track of stream.getTracks()) track.stop();
		});
	}

	/**
	 * Sends `track` in place of the one of its kind (KeptCall: a headset came or went, or another
	 * device was picked), keeping it off if it was: an off one is never sent.
	 */
	async replaceTrack(track: MediaStreamTrack): Promise<void> {
		const kind = track.kind as MediaKind;
		const off = this.muted[kind];
		if (off && (kind === 'video' || !this.#keepsMic)) {
			// An off one stays let go, its light off: the new one opens when turned on.
			track.stop();
			return;
		}
		track.enabled = !off && !(kind === 'audio' && (this.#hushed || this.#paused));
		const before = this.local?.getTracks() ?? [];
		this.local = new MediaStream([...before.filter((t) => t.kind !== kind), track]);
		if (kind === 'audio') await this.voice.send();
		else await this.#picture.send();
		for (const t of before) if (t.kind === kind) t.stop();
	}

	/**
	 * Publishes `stream` on `pc`: an offer to the room, which answers with `voice-joined`. A
	 * place for the microphone and camera is always sent, so they can be turned on later without
	 * a new offer; what is off is let go of and sends nothing, and the room is told so.
	 */
	async #publish(pc: RTCPeerConnection, stream: MediaStream): Promise<void> {
		this.local = stream;
		this.camera = true;
		const [video] = stream.getVideoTracks();
		if (video && this.muted.video) {
			video.stop();
			this.local = new MediaStream(stream.getAudioTracks());
		}
		const sentVideo = video && !this.muted.video ? video : undefined;
		this.#letGoOfMic();
		this.hush();
		const sending = sendMedia(pc, this.local.getAudioTracks()[0], sentVideo);
		this.#senders = sending.senders;
		this.screen.sender = sending.screen;
		this.route.lock?.lock(sending);
		await this.voice.send();
		await pc.setLocalDescription(await pc.createOffer());
		await gathered(pc);
		this.#send({
			type: 'voice-join',
			sdp: pc.localDescription?.sdp ?? '',
			tracks: sending.tracks(),
			...(this.keeper.picked.mirror && { mirrored: true as const })
		});
	}

	/** Cameras can be on here: the Storyteller's switch is, there is data, and this browser can. */
	get canShow(): boolean {
		return this.videoOn && !this.camerasOff && this.cameras;
	}

	/** The call carries this device's voice now: it is on, and nobody else's nomination is open. */
	get canTalk(): boolean {
		return this.voiceOn && !this.moderation.quiet;
	}

	/** The room changed whether the call carries `kind`: off here too, and back on after. */
	#carry(kind: MediaKind, change: () => void): void {
		const carried = () => (kind === 'audio' ? this.canTalk : this.canShow);
		const was = carried();
		change();
		const on = carried();
		// Voice can go off while the microphone is waiting out a nomination: let go of it then.
		if (kind === 'audio' && !on) this.#letGoOfMic();
		if (was === on || !(this.local || this.status === 'joining')) return;
		if (!on && !this.muted[kind]) {
			this.#offByRoom.push(kind);
			this.mute(kind, true, false);
		} else if (on && this.#offByRoom.includes(kind)) {
			this.#offByRoom = this.#offByRoom.filter((off) => off !== kind);
			this.mute(kind, false, false);
		}
	}

	/**
	 * Turns this device's microphone or camera on or off, without leaving. One the Storyteller
	 * turned off stays off (the room sends it to nobody anyway). `chosen`: by the person, not the app.
	 */
	mute(kind: MediaKind, muted: boolean, chosen = true): void {
		if (chosen && kind === 'video' && !muted) this.watch.cameraChosen();
		const held = kind === 'audio' ? this.moderation.muted : this.moderation.cameraOff;
		const carried = kind === 'audio' ? this.canTalk : this.canShow;
		const off = muted || held === true || !carried;
		this.muted = { ...this.muted, [kind]: off };
		void this.#switch(kind, off).catch((error) => {
			this.problem = error instanceof Error ? error.message : String(error);
		});
	}

	/**
	 * Off sends nothing at all, not silence or black frames: the sender's track is taken away,
	 * and the microphone or camera is let go, so the device stops saying it is in use and the
	 * camera's light goes off (Trevor, 2026-12-17: "being off for audio and video is enough to
	 * disable transmission?"; 2026-12-25: "My phone says microphone is in use even when
	 * microphone has been turned off"). The room also stops asking for what is off, so the
	 * others see the picture. On opens it again.
	 */
	async #switch(kind: MediaKind, off: boolean): Promise<void> {
		const senders = this.#senders[kind];
		if (!this.local) return;
		if (kind === 'audio') {
			// Turned off again, or it couldn't be opened.
			if (!off && !(await this.#holdMic())) return;
			this.hush();
			await this.voice.send();
			if (off) this.#letGoOfMic();
			// A microphone sending nothing makes the call server wait 8 s for each pull of it.
			this.#send({ type: 'voice-mic', on: !off });
			return;
		}
		if (!this.camera || !senders.length) return;
		if (off) {
			await this.#picture.send();
			// Turned on again meanwhile, which sent it again.
			if (!this.muted.video) return;
			this.#letGo('video');
		} else {
			if (!(await this.#hold('video'))) return;
			await this.#picture.send();
		}
		this.#send({ type: 'voice-camera', on: !off });
	}

	/**
	 * Opens the microphone or camera, if it was let go of; whether it is held and still on once
	 * it has started.
	 */
	async #hold(kind: MediaKind): Promise<boolean> {
		const held = () => !!this.local?.getTracks().some((track) => track.kind === kind);
		if (!held()) {
			const track = await openTrack(kind, this.keeper.deviceFor(kind), this.pro);
			if (!track) return false;
			// Turned off, left or opened by a second press while it was starting.
			if (this.muted[kind] || !this.local || held()) track.stop();
			else {
				this.local = new MediaStream([...this.local.getTracks(), track]);
				this.keeper.watchTracks();
			}
		}
		return !this.muted[kind] && held();
	}

	/** `#hold` for the microphone: one that can't be opened shows as off, with what to do. */
	async #holdMic(): Promise<boolean> {
		try {
			return await this.#hold('audio');
		} catch (error) {
			if (!(error instanceof MediaOpenError)) throw error;
			this.muted = { ...this.muted, audio: true };
			this.problem = problemText(error.problem, ['audio'], thisPlatform());
			return false;
		}
	}

	#letGo(kind: MediaKind): void {
		const tracks = this.local?.getTracks() ?? [];
		if (!tracks.some((track) => track.kind === kind)) return;
		for (const track of tracks) if (track.kind === kind) track.stop();
		this.local = new MediaStream(tracks.filter((track) => track.kind !== kind));
	}

	/**
	 * An off microphone is still held in two cases, where the voice must be back the moment it is
	 * wanted: push to talk waits for the next press, and someone else's nomination for its end.
	 */
	get #keepsMic(): boolean {
		if (this.moderation.muted || !this.voiceOn) return false;
		if (this.moderation.quiet) return this.#offByRoom.includes('audio');
		return callSettings.current.talk === 'push';
	}

	/** Lets go of an off microphone, so the device stops saying it is in use. */
	#letGoOfMic(): void {
		if (this.muted.audio && !this.#keepsMic) this.#letGo('audio');
	}

	/** Push to talk: the microphone stays on but `hushed`, sending silence, until it is held. */
	hush(hushed = this.#hushed): void {
		this.#hushed = hushed;
		const open = !this.muted.audio && !hushed && !this.#paused;
		for (const track of this.local?.getAudioTracks() ?? []) track.enabled = open;
	}

	/**
	 * The screen showing the call went: silent until the next one, which `resume`s it. The face it
	 * showed big goes back to small, as the next screen may show no faces.
	 */
	pause(): void {
		if (this.spotlit) this.spotlight(undefined);
		this.#paused = true;
		this.hush();
	}

	/** A screen shows the call; `switches` is the socket that turns it on and off from there. */
	resume(switches: VoiceSocket = this.#socket): void {
		this.#switches = switches;
		this.#paused = false;
		this.hush();
	}

	/** Follows what the Storyteller did to this device. */
	#moderated(view: ModerationView): void {
		const before = this.moderation;
		this.#carry('audio', () => (this.moderation = view));
		if (view.muted && !before.muted) this.mute('audio', true);
		if (view.cameraOff && !before.cameraOff) this.mute('video', true);
		if (view.removed && !before.removed) {
			// Out of the call: the keeper stops rejoining too, until the person joins again.
			const inCall = !!this.#pc;
			this.#out();
			if (inCall) this.status = 'ready';
		}
	}

	/** Out of the call, and not trying to be in it: nothing to keep up or to watch. */
	#out(): void {
		this.#want = undefined;
		this.keeper.left();
		this.watch.left();
		this.#closeConnection();
	}

	leave(): void {
		this.#send({ type: 'voice-leave' });
		this.#out();
		this.status = 'ready';
	}

	/** Leaves the call, if in it, and stops hearing the room's voice messages. */
	stop(): void {
		if (this.#pc || this.local) this.#send({ type: 'voice-leave' });
		this.#out();
		// A screen may still show it: nothing to join until the room answers another one.
		this.status = 'connecting';
		this.#release();
		this.onStop?.();
	}

	/** Closes the connection; the microphone and camera too, unless `keep` is the stream to keep. */
	#closeConnection(keep?: MediaStream): void {
		this.#pc?.close();
		this.#pc = undefined;
		stopCopies(this.#senders.video);
		if (!keep) {
			for (const track of this.local?.getTracks() ?? []) track.stop();
			this.local = undefined;
			this.camera = false;
			this.voice.stop();
		}
		this.screen.dropped();
		this.#senders = { audio: [], video: [] };
		this.#picture.stop();
		this.spotlit = undefined;
		this.#tracks = NO_TRACKS;
		this.#incoming = {};
	}

	#connection(keep?: MediaStream): RTCPeerConnection {
		this.#closeConnection(keep);
		const pc = new RTCPeerConnection(this.route.connection);
		pc.addEventListener('track', (event) => {
			if (pc !== this.#pc) return;
			const mid = event.transceiver.mid;
			const incoming = mid ? this.#incoming[mid] : undefined;
			if (!mid || !incoming) return;
			const stream = new MediaStream([event.track]);
			const kind = event.track.kind as MediaKind;
			this.route.lock?.open(event.receiver, incoming, kind);
			if (incoming.track === SCREEN) return this.screen.arrived(mid, stream);
			const media: RemoteMedia = { mid, speaker: incoming.speaker, kind, stream };
			this.#tracks = arrived(this.#tracks, media, !event.track.muted);
			event.track.addEventListener('unmute', () => {
				if (pc === this.#pc) this.#tracks = playing(this.#tracks, mid);
			});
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

	#queue(step: () => Promise<void>): void {
		this.#chain = this.#chain.then(step).catch((error) => {
			this.problem = error instanceof Error ? error.message : String(error);
		});
	}

	#receive(raw: ServerMessage): void {
		const message = raw as unknown as VoiceServerMessage | ModerationServerMessage | StreamStatus;
		if (this.chatMessage(message) || this.noticed(message)) return;
		switch (message.type) {
			case 'voice-moderation':
				this.#moderated(message.view);
				return;
			case 'voice-unavailable':
				this.status = 'unavailable';
				this.problem = UNAVAILABLE[message.reason];
				// The room turned down a join or a rejoin (voice off, call full, allowance used up):
				// stop trying until the call is open to this device again.
				if (this.#want) this.#out();
				return;
			case 'voice-cameras-off':
				this.problem = CAMERAS_OFF;
				this.#carry('video', () => (this.camerasOff = true));
				return;
			case 'voice-cameras-on':
				if (this.problem === CAMERAS_OFF) this.problem = undefined;
				this.#carry('video', () => (this.camerasOff = false));
				return;
			case 'voice-large':
				this.#picture
					.showLarge(message.on ? { hd: message.hd === true } : undefined)
					.catch((error) => console.warn('large picture', error));
				return;
			case 'voice-ice':
				this.route.take(message);
				// Turned down where the call was (no data left, no way to lock), it may be let in here.
				if (this.status === 'unavailable') this.problem = undefined;
				if (['connecting', 'unavailable'].includes(this.status)) this.status = 'ready';
				// Moved to the Storyteller's computer: out of it until this person says yes.
				if (this.route.asks) return this.#want && this.leave();
				// Sent after every (re)connect of the room socket: the room forgot this device's session.
				this.keeper.signal({ type: 'socket-back' });
				return;
			case 'voice-keys':
				return this.route.lock?.keys(message);
			case 'voice-view': {
				// The call is voice or video: with only chat on, phones don't connect.
				const media = message.on && !(message.noVoice && message.noVideo);
				// The Storyteller ended the call: out of it, ready to be in it again when it restarts.
				if (!media && this.on && (this.#pc || this.local)) {
					this.#offByRoom = [];
					this.#out();
					this.status = 'ready';
				}
				// Started again after the room turned this device down while it was off: in again.
				if (media && this.status === 'unavailable' && this.route.known) {
					this.status = 'ready';
					this.problem = undefined;
				}
				this.on = media;
				this.room = { voice: media && !message.noVoice, video: media && !message.noVideo };
				// Checked again here: the button opens only Discord, whatever the server says.
				this.discord = discordLink(message.discord);
				this.view = message.view;
				this.names = this.noStoryteller ? withoutStoryteller(message.names) : message.names;
				this.you = message.you;
				this.pictures = roomImagePaths(this.code, message.pictures);
				this.seats = this.waitingRoom ? withStoryteller(message.seats) : (message.seats ?? {});
				const gained = !this.pro && message.pro === true;
				this.pro = message.pro === true;
				if (gained && this.status === 'in') this.#queue(() => this.#picture.grow());
				const before = this.maySend;
				const may = (kind: MediaKind) => media && !message.cantSend?.includes(kind);
				this.#carry('audio', () => (this.voiceOn = may('audio') && !message.noVoice));
				this.#carry('video', () => (this.videoOn = may('video') && !message.noVideo));
				// Listening only, and may send now (they took a seat): in again with their microphone.
				if (this.#want?.listenOnly && !before && this.maySend) this.leave();
				this.chatAllowed(message);
				this.blocks?.ask(Object.keys(this.names));
				this.chatMoved(message.view, this.#role === 'host');
				this.reactions.allowed = message.react === true;
				this.screen.told(message);
				return;
			}
			case 'voice-joined':
				this.#queue(async () => {
					if (message.sdp)
						await this.#pc?.setRemoteDescription({
							type: 'answer',
							sdp: withOpusDtx(message.sdp)
						});
					this.status = 'in';
					this.keeper.joined();
					this.#picture.joined();
					// Turned on while joining, too late to be opened with the rest: opened now.
					if (this.local && !this.muted.video && !this.local.getVideoTracks().length)
						this.mute('video', false);
					if (this.local && !this.muted.audio && !this.local.getAudioTracks().length)
						this.mute('audio', false, false);
					// After a rejoin: the face this phone showed big stays big, and unseen ones unsent.
					if (this.spotlit) this.#send({ type: 'voice-spotlight', speaker: this.spotlit });
					this.unseen.joined();
					this.watch.joined();
				});
				return;
			case 'voice-offer':
				if (message.sdp.length > FULL_OFFER) return this.keeper.signal({ type: 'connection-full' });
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
			case 'voice-transcribing':
				this.captions.receive(message);
				return;
			case 'voice-react':
				this.reactions.show(message.from, message.emoji);
				return;
			case 'voice-closed':
				this.#tracks = closedTracks(this.#tracks, message.mids);
				this.screen.closed(message.mids);
				for (const mid of message.mids) delete this.#incoming[mid];
				return;
			case 'voice-error':
				if (this.chatRefusal(message.reason)) return;
				if (message.reason === 'voice-screen') return this.screen.refused();
				this.problem = `The room couldn’t do that (${message.reason}).`;
				return;
		}
	}
}
