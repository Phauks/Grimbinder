/**
 * How this device takes part in a game's call, kept in this browser only: where the faces
 * show, how big and in what frame, whether its microphone and camera start on, and whether it
 * is heard all the time or only while a key or button is held.
 */
import type { GateSetting } from '#lib/core/sync/voice-gate.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:call-settings:v1';

/**
 * Where the faces show (Trevor, 2026-12-17: "We need options, alternative views ... build it
 * in a way that we can design others in the future"). Each is its own layout fed the same
 * faces (CameraView): on the seats of the board, in a column beside it, or in a row under it
 * (Trevor, 2026-12-31: "placement of videos beneath the game in a row").
 */
export const CAMERA_VIEWS = ['seats', 'beside', 'below'] as const;
export type CameraView = (typeof CAMERA_VIEWS)[number];

/**
 * How big a face is on its seat (Trevor, 2026-12-17: "change the videos so it takes up the
 * space of the token, and the token they are is small"): small at the token's edge, or filling
 * the seat with the token small on it.
 */
export const FACE_SIZES = ['small', 'big'] as const;
export type FaceSize = (typeof FACE_SIZES)[number];

/**
 * The shape of every face's frame (Trevor, 2026-12-17: "circles or squares/rectangles of the
 * original video"): a circle, a square, or the camera's own rectangle.
 */
export const FACE_SHAPES = ['circle', 'square', 'video'] as const;
export type FaceShape = (typeof FACE_SHAPES)[number];

/**
 * How a private talk looks to this device's person (Trevor's pick, 2026-12-22, "A: on the grim",
 * and "Allow this to be customized as well"): on the board, the rest dimmed, or as big faces
 * over it, which takes more data.
 */
export const TALK_LOOKS = ['grim', 'big'] as const;
export type TalkLook = (typeof TALK_LOOKS)[number];

/**
 * What takes the noise out of this device's voice (Trevor, 2026-12-22, voice-cleaner.ts): our own
 * speech model, the browser's own removal, or nothing.
 */
export const NOISE_REMOVALS = ['strong', 'standard', 'off'] as const;
export type NoiseRemoval = (typeof NOISE_REMOVALS)[number];

/**
 * Where a shared screen shows on this device (Trevor, 2026-12-24: "Allow both"): over the board,
 * large, or in the middle of it with everyone still round it.
 */
export const SCREEN_PLACES = ['over', 'middle'] as const;
export type ScreenPlace = (typeof SCREEN_PLACES)[number];

/** The key held to talk: `code` is its place on the keyboard, `label` what is printed on it. */
export interface TalkKey {
	code: string;
	label: string;
}

export interface CallSettings {
	/** Faces on the seats unless picked otherwise (Trevor's pick, 2026-12-17: "A"). */
	view: CameraView;
	size: FaceSize;
	shape: FaceShape;
	talkLook: TalkLook;
	screen: ScreenPlace;
	/** The microphone starts on: a table where people talk, as they would sitting round it. */
	mic: boolean;
	/** The camera starts off until this device turns it on once, then as it was last left. */
	camera: boolean;
	/** Voice and video set-up was shown once here (CallSetup), so the call is joined unasked. */
	ready: boolean;
	/** Shows captions of what this device hears (Trevor, 2026-12-22: "enabled per user"). */
	captions: boolean;
	/** Lists what this device hears in the Transcript (Trevor, 2026-12-23), captions shown or not. */
	transcript: boolean;
	/** Agrees to its owner's voice being captioned for the people who hear them. */
	captionMe: boolean;
	/** Its owner signs, so their picture never slows while their microphone is quiet. */
	signs: boolean;
	/** What's behind its owner is blurred before their camera is sent (blur/blur-step.ts). */
	blur: boolean;
	/** Their camera zooms in on their face and follows it (centre/centre-step.ts). */
	centre: boolean;
	/** The browser's own unless picked otherwise: Strong takes more of the battery. */
	noise: NoiseRemoval;
	/**
	 * How loud this device's voice must be to be sent (Trevor, 2026-12-23: "allow setting microphone
	 * sensitivity"). Everything is, until its owner sets it, so no quiet voice is cut unasked.
	 */
	sensitivity: GateSetting;
	/** Heard all the time, or only while held (push-to-talk.svelte.ts). */
	talk: 'open' | 'push';
	talkKey: TalkKey;
	/** The call goes on in a small window when its owner leaves the tab (float/call-float.svelte.ts). */
	floatOnLeave: boolean;
}

const DEFAULTS: CallSettings = {
	view: 'seats',
	size: 'small',
	shape: 'circle',
	talkLook: 'grim',
	screen: 'over',
	mic: true,
	camera: false,
	ready: false,
	captions: false,
	transcript: false,
	captionMe: false,
	signs: false,
	blur: false,
	centre: false,
	noise: 'standard',
	sensitivity: { level: 0, auto: false },
	talk: 'open',
	talkKey: { code: 'KeyV', label: 'V' },
	floatOnLeave: true
};

function parseKey(raw: unknown): TalkKey {
	const { code, label } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return typeof code === 'string' && typeof label === 'string' && code && label
		? { code, label }
		: DEFAULTS.talkKey;
}

function parseSensitivity(raw: unknown): GateSetting {
	const { level, auto } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const kept = typeof level === 'number' && level >= 0 && level <= 1;
	return { level: kept ? level : DEFAULTS.sensitivity.level, auto: auto === true };
}

function parse(raw: unknown): CallSettings {
	const stored = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return {
		view: CAMERA_VIEWS.find((view) => view === stored.view) ?? DEFAULTS.view,
		size: FACE_SIZES.find((size) => size === stored.size) ?? DEFAULTS.size,
		shape: FACE_SHAPES.find((shape) => shape === stored.shape) ?? DEFAULTS.shape,
		talkLook: TALK_LOOKS.find((look) => look === stored.talkLook) ?? DEFAULTS.talkLook,
		screen: SCREEN_PLACES.find((place) => place === stored.screen) ?? DEFAULTS.screen,
		mic: stored.mic !== false,
		camera: stored.camera === true,
		ready: stored.ready === true,
		captions: stored.captions === true,
		transcript: stored.transcript === true,
		captionMe: stored.captionMe === true,
		signs: stored.signs === true,
		blur: stored.blur === true,
		centre: stored.centre === true,
		noise: NOISE_REMOVALS.find((noise) => noise === stored.noise) ?? DEFAULTS.noise,
		sensitivity: parseSensitivity(stored.sensitivity),
		talk: stored.talk === 'push' ? 'push' : 'open',
		talkKey: parseKey(stored.talkKey),
		floatOnLeave: stored.floatOnLeave !== false
	};
}

/** CSS pixels: a tablet held sideways, as the Features page shows the app on a computer. */
const SAMPLE_CAPTIONS = 960;

class CallSettingsState {
	/**
	 * The Features page's sample call is set up already, and shows captions where they leave room
	 * for the rest; what is tried there never changes how this device joins a real one.
	 */
	readonly #sample = inSampleFrame();
	#current = $state<CallSettings>(
		this.#sample
			? { ...DEFAULTS, ready: true, captions: innerWidth >= SAMPLE_CAPTIONS }
			: readParsed(KEY, parse)
	);

	get current(): CallSettings {
		return this.#current;
	}

	update(patch: Partial<CallSettings>): void {
		this.#current = { ...this.#current, ...patch };
		// Private browsing or full storage: it lasts until the page closes.
		if (!this.#sample) writeStored(KEY, this.#current);
	}
}

export const callSettings = new CallSettingsState();
