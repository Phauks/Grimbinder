/**
 * Keeps this phone in the room's call (online play): joins again after the network changes or
 * the phone sleeps, opens the microphone again when iOS stops it, follows a Bluetooth headset
 * coming and going, keeps the screen on, and starts the others' sound when the browser waits
 * for a tap. What to do is decided in core/sync/call-recovery.ts; this listens and acts.
 */
import {
	GRACE_MS,
	JOIN_TIMEOUT_MS,
	recover,
	rejoinDelay,
	type CallAction,
	type CallSignal,
	type RTCPeerConnectionStateName
} from '#lib/core/sync/call-recovery.ts';
import {
	flipTarget,
	inputMoved,
	inputToOpen,
	listedInputs,
	type CameraFacing,
	type MediaInput
} from '#lib/core/sync/call-devices.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import { keepScreenAwake } from '#lib/features/day/timer-wake-lock.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	MediaOpenError,
	micPermission,
	openTrack,
	problemText,
	setCallAudio,
	thisPlatform
} from './call-media.ts';

/** What the keeper needs of the call (VoiceCall). */
export interface KeptCall {
	/** The person joined and hasn't left. */
	readonly wanted: boolean;
	readonly connectionState: RTCPeerConnectionStateName | undefined;
	readonly local: MediaStream | undefined;
	/** Joins again with a new session, keeping the microphone and camera. */
	rejoin(): void;
	/** Puts `track` in place of the one of its kind being sent, keeping it muted if that was. */
	replaceTrack(track: MediaStreamTrack): Promise<void>;
}

/**
 * The person's picked microphone and camera, by device id (none: the system's default), and the
 * side of the phone Flip camera last turned to (with no camera picked).
 */
const PICKED_KEY = 'grim-games:call-devices:v1';
interface Picked {
	v: 1;
	audio?: string;
	video?: string;
	facing?: CameraFacing;
}
function readPicked(): Picked {
	const raw = readStored<Picked>(PICKED_KEY);
	return raw?.v === 1 ? raw : { v: 1 };
}

/** A device as enumerateDevices lists it. */
type Device = MediaInput & { kind: MediaDeviceKind };

/** How long an iOS microphone may stay muted after the app is shown before it is opened again. */
const MUTED_GRACE_MS = 1500;

export class CallKeeper {
	/** The call dropped and is being joined again. */
	reconnecting = $state(false);
	/** Microphones and cameras to pick from (labels show once the person has allowed them). */
	mics = $state<MediaInput[]>([]);
	cameras = $state<MediaInput[]>([]);
	picked = $state<Picked>(readPicked());
	/** Whether the site may use the microphone, where the browser says. */
	permission = $state<PermissionState>();
	/** Others' sound the browser won't start until this page is tapped (autoplay rules). */
	silent = $state(0);
	/** The microphone or camera stopped and couldn't be opened again: what to do about it. */
	problem = $state<string>();

	readonly #call: KeptCall;
	#watching = false;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#timerFor: 'grace' | 'rejoin' | 'join-timeout' | undefined;
	#attempt = 0;
	#rawDevices: Device[] = [];
	// Not reactive on purpose: `silent` carries the count the page shows.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #remote = new Set<HTMLMediaElement>();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #blocked = new Set<HTMLMediaElement>();
	readonly #tracks = new WeakSet<MediaStreamTrack>();

	constructor(call: KeptCall) {
		this.#call = call;
		void micPermission((state) => (this.permission = state)).then((state) => {
			this.permission = state;
		});
		void this.#refreshDevices();
	}

	/** The call joined (or joined again): watch the network, the screen and the devices. */
	joined(): void {
		this.problem = undefined;
		this.#watchTracks();
		void this.#refreshDevices();
		if (this.#watching) return;
		this.#watching = true;
		addEventListener('online', this.#onNetwork);
		connection()?.addEventListener('change', this.#onNetwork);
		document.addEventListener('visibilitychange', this.#onShown);
		addEventListener('pageshow', this.#onShown);
		navigator.mediaDevices?.addEventListener('devicechange', this.#onDevices);
		// A sleeping screen ends the call on iOS and soon after on Android: keep it on.
		keepScreenAwake(true, 'call');
		setCallAudio(true);
	}

	/** The person left the call, or the page is going. */
	left(): void {
		this.#clearTimer();
		this.#attempt = 0;
		this.reconnecting = false;
		if (!this.#watching) return;
		this.#watching = false;
		removeEventListener('online', this.#onNetwork);
		connection()?.removeEventListener('change', this.#onNetwork);
		document.removeEventListener('visibilitychange', this.#onShown);
		removeEventListener('pageshow', this.#onShown);
		navigator.mediaDevices?.removeEventListener('devicechange', this.#onDevices);
		keepScreenAwake(false, 'call');
		setCallAudio(false);
	}

	/** Something happened that may need the call joined again. */
	signal(signal: CallSignal): void {
		const call = this.#call;
		const action = recover(signal, {
			wanted: call.wanted,
			connection: call.connectionState,
			online: navigator.onLine
		});
		this.#act(action);
	}

	/** Picks the microphone or camera to use (none: the system's default), now and next time. */
	async pick(kind: MediaKind, deviceId: string | undefined): Promise<void> {
		// A picked camera says which side by itself: Flip camera's side no longer applies.
		this.picked =
			kind === 'video'
				? { ...this.picked, video: deviceId, facing: undefined }
				: { ...this.picked, audio: deviceId };
		writeStored(PICKED_KEY, this.picked);
		const using = this.#call.local?.getTracks().find((t) => t.kind === kind);
		if (using) await this.#reopen(kind, kind === 'video' ? using : undefined);
	}

	/** There is another camera to flip to. */
	get canFlip(): boolean {
		return this.cameras.length > 1;
	}

	/**
	 * Flip camera: turns to the phone's other side, or a computer's next camera, in the call
	 * without leaving it (the others see the new picture on the same connection), and next time.
	 */
	async flip(): Promise<void> {
		const sending = this.#call.local?.getVideoTracks().find((t) => t.readyState === 'live');
		const settings = sending?.getSettings();
		// Before the call no camera says which way it faces: a phone opens its front first.
		const facing = settings
			? settings.facingMode
			: (this.picked.facing ?? (thisPlatform() === 'desktop' ? undefined : 'user'));
		const to = flipTarget(this.cameras, {
			deviceId: settings?.deviceId ?? this.deviceFor('video'),
			facing
		});
		if (!to) return;
		this.picked =
			'facing' in to
				? { ...this.picked, video: undefined, facing: to.facing }
				: { ...this.picked, video: to.deviceId, facing: undefined };
		writeStored(PICKED_KEY, this.picked);
		if (sending) await this.#reopen('video', sending);
	}

	/** The device to open for `kind`: the picked one while it is connected. */
	deviceFor(kind: MediaKind): string | undefined {
		return inputToOpen(kind === 'audio' ? this.mics : this.cameras, this.picked[kind]);
	}

	/**
	 * Plays another person's sound or picture in `el`. A browser that wants a tap first (iOS
	 * before this page used the microphone, Chrome before any tap) leaves it counted in `silent`
	 * until `hear()`.
	 */
	play(el: HTMLMediaElement, stream: MediaStream): () => void {
		el.srcObject = stream;
		this.#remote.add(el);
		this.#start(el);
		return () => {
			this.#remote.delete(el);
			this.#blocked.delete(el);
			this.silent = this.#blocked.size;
		};
	}

	/** Starts every sound the browser held back; call from a tap. */
	hear(): void {
		for (const el of [...this.#blocked]) this.#start(el);
	}

	#start(el: HTMLMediaElement): void {
		el.play().then(
			() => {
				this.#blocked.delete(el);
				this.silent = this.#blocked.size;
			},
			(error: unknown) => {
				if (error instanceof DOMException && error.name === 'NotAllowedError') {
					this.#blocked.add(el);
					this.silent = this.#blocked.size;
				}
			}
		);
	}

	#act(action: CallAction): void {
		switch (action) {
			case 'rejoin':
				return this.#scheduleRejoin();
			case 'wait':
				if (this.#timerFor === 'rejoin') return;
				this.reconnecting = this.#call.connectionState !== 'connected';
				this.#setTimer('grace', GRACE_MS, () => this.signal({ type: 'grace-over' }));
				return;
			case 'check-media':
				void this.#checkMedia();
				for (const el of this.#remote) if (el.paused) this.#start(el);
				return;
			case 'settled':
				this.#clearTimer();
				this.#attempt = 0;
				this.reconnecting = false;
				return;
			case 'none':
				if (this.#timerFor === 'grace') this.#clearTimer();
				if (this.#call.connectionState === 'connected') this.reconnecting = false;
				return;
		}
	}

	#scheduleRejoin(): void {
		if (this.#timerFor === 'rejoin') return;
		this.reconnecting = true;
		this.#setTimer('rejoin', rejoinDelay(this.#attempt++), () => {
			if (!this.#call.wanted) return;
			this.#call.rejoin();
			// An answer lost with a socket that dropped mid-join never connects: try again.
			this.#setTimer('join-timeout', JOIN_TIMEOUT_MS, () => {
				if (this.#call.connectionState !== 'connected') this.#scheduleRejoin();
			});
		});
	}

	#setTimer(kind: 'grace' | 'rejoin' | 'join-timeout', ms: number, run: () => void): void {
		this.#clearTimer();
		this.#timerFor = kind;
		this.#timer = setTimeout(() => {
			this.#timer = undefined;
			this.#timerFor = undefined;
			run();
		}, ms);
	}

	#clearTimer(): void {
		clearTimeout(this.#timer);
		this.#timer = undefined;
		this.#timerFor = undefined;
	}

	/** Listens to each new microphone and camera track for being stopped by the system. */
	#watchTracks(): void {
		for (const track of this.#call.local?.getTracks() ?? []) {
			if (this.#tracks.has(track)) continue;
			this.#tracks.add(track);
			// A Bluetooth headset switched off or a phone call ends the track (Chrome); iOS mutes it.
			track.addEventListener('ended', () => {
				if (this.#call.wanted && document.visibilityState === 'visible')
					void this.#reopen(track.kind as MediaKind);
			});
		}
	}

	/** After the app was hidden: opens again what the system stopped or left muted. */
	async #checkMedia(): Promise<void> {
		if (document.visibilityState !== 'visible') return;
		const tracks = this.#call.local?.getTracks() ?? [];
		for (const track of tracks.filter((t) => t.readyState === 'ended'))
			await this.#reopen(track.kind as MediaKind);
		if (!tracks.some((t) => t.readyState === 'live' && t.muted)) return;
		await new Promise((resolve) => setTimeout(resolve, MUTED_GRACE_MS));
		for (const track of this.#call.local?.getTracks() ?? [])
			if (track.readyState === 'live' && track.muted) await this.#reopen(track.kind as MediaKind);
	}

	/**
	 * Opens the microphone or camera again and sends it in place of the old one. A camera being
	 * swapped for another is let go first (`release`): many phones can't hold two cameras open,
	 * and iOS ends the old one itself when the new one opens.
	 */
	async #reopen(kind: MediaKind, release?: MediaStreamTrack): Promise<void> {
		// stop() fires no `ended`, so the old track's listener doesn't open it again.
		release?.stop();
		try {
			const track = await openTrack(kind, this.deviceFor(kind), this.picked.facing);
			await this.#call.replaceTrack(track);
			this.problem = undefined;
			this.#watchTracks();
		} catch (error) {
			this.problem =
				error instanceof MediaOpenError
					? problemText(error.problem, [kind], thisPlatform())
					: `The ${kind === 'audio' ? 'microphone' : 'camera'} stopped. Join again to start it.`;
		}
	}

	async #refreshDevices(): Promise<void> {
		let raw: MediaDeviceInfo[];
		try {
			raw = (await navigator.mediaDevices?.enumerateDevices()) ?? [];
		} catch {
			return;
		}
		const before = this.#rawDevices;
		const after: Device[] = raw.map(({ deviceId, label, kind }) => ({ deviceId, label, kind }));
		this.#rawDevices = after;
		const of = (list: Device[], kind: MediaDeviceKind): MediaInput[] =>
			list.filter((d) => d.kind === kind).map(({ deviceId, label }) => ({ deviceId, label }));
		this.mics = listedInputs(of(after, 'audioinput'));
		this.cameras = listedInputs(of(after, 'videoinput'));
		// Before the person allowed the microphone, the list has no names or ids to compare.
		if (!before.some((d) => d.label) || !this.#call.wanted) return;
		for (const [kind, device] of [
			['audio', 'audioinput'],
			['video', 'videoinput']
		] as const) {
			const track = this.#call.local?.getTracks().find((t) => t.kind === kind);
			if (!track) continue;
			const using = track.getSettings().deviceId;
			if (inputMoved(of(before, device), of(after, device), using, this.picked[kind]))
				await this.#reopen(kind);
		}
	}

	readonly #onNetwork = () => this.signal({ type: 'network' });

	readonly #onShown = (event: Event) => {
		if (document.visibilityState !== 'visible') return;
		// pageshow fires on first load too; only a page restored from the back-forward cache counts.
		if (event instanceof PageTransitionEvent && !event.persisted) return;
		this.signal({ type: 'shown' });
	};

	readonly #onDevices = () => void this.#refreshDevices();
}

/** The Network Information API (Chrome on Android): says when the phone moves networks. */
function connection(): EventTarget | undefined {
	return (navigator as Navigator & { connection?: EventTarget }).connection;
}
