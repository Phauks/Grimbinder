/**
 * Opening this device's microphone and camera for the room's call, and saying plainly what went
 * wrong (online play). What each error means is in core/sync/call-devices.ts.
 */
import {
	callPlatform,
	mediaProblem,
	type CallPlatform,
	type MediaProblem
} from '#lib/core/sync/call-devices.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import type { VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { blurStep } from './blur/blur-step.ts';
import type { Lines } from '#lib/core/sync/call-upload.ts';
import { cameraSize } from './call-pictures.ts';
import { callSettings } from './call-settings.svelte.ts';
import { changedCamera, type PictureSize } from './camera/changed-camera.ts';
import { centreStep } from './centre/centre-step.ts';
import { browserCleans } from './voice-cleaner.ts';
import { ownApp } from '#lib/ui/own-app.ts';
import { thisBrowser } from '#lib/features/settings/data/keep-data.ts';

/** Why voice can't be used, in words. */
export const UNAVAILABLE: Record<
	Extract<VoiceServerMessage, { type: 'voice-unavailable' }>['reason'],
	string
> = {
	'not-set-up': 'Voice isn’t set up on this server.',
	off: 'The Storyteller hasn’t started voice.',
	full: 'This call is full for spectators.',
	suspended: 'Your account is suspended, so it can’t join calls.',
	'no-lock': 'This browser is too old for a call on the Storyteller’s computer. Update it to join.',
	budget: 'Voice and video are off for now: this month’s allowance is used up.'
};

/** Said to a browser that can't use the calls' one video format (core/sync/camera-codec.ts). */
export const NO_CAMERAS =
	'This browser can only use voice in calls. Update it to send and see cameras.';
/** Said where calls can't work at all: our own app on Linux, whose web engine has none (M205). */
export const noCallsHere = (): string =>
	ownApp()
		? 'Calls don’t work in the app on Linux yet. Open the game in your browser to talk.'
		: 'This browser can’t do calls. Open the game in another one to talk.';
export const CAMERAS_OFF =
	'Cameras are off for now: this month’s video allowance is nearly used up.';

/** getUserMedia failed: why, and the error it threw. */
export class MediaOpenError extends Error {
	readonly problem: MediaProblem;
	readonly kinds: MediaKind[];

	constructor(problem: MediaProblem, kinds: MediaKind[], cause?: unknown) {
		super(problem, { cause });
		this.problem = problem;
		this.kinds = kinds;
	}
}

/** What to open, and from which device (none: the system's default). */
export interface MediaWanted {
	audio: boolean;
	video: boolean;
	mic?: string;
	camera?: string;
	/** The game has Pro: a camera large enough for an HD face (call-pictures.ts). */
	pro?: boolean;
}

/**
 * Speech settings for a call: echo cancellation so a phone on speaker doesn't send the room back
 * to itself, automatic gain, and noise suppression unless Noise removal is our own or off, which
 * browsers apply to calls (w3.org/TR/mediacapture-streams constrainable properties).
 */
async function audioConstraints(mic: string | undefined): Promise<MediaTrackConstraints> {
	return {
		echoCancellation: true,
		noiseSuppression: await browserCleans(),
		autoGainControl: true,
		...(mic ? { deviceId: { exact: mic } } : {})
	};
}

function sizeConstraints(lines: Lines, fps = cameraSize(lines).fps): MediaTrackConstraints {
	const { width, height } = cameraSize(lines);
	return {
		width: { ideal: width },
		height: { ideal: height },
		frameRate: { ideal: fps, max: fps }
	};
}

/** Changes an open camera to the size for `lines`; one that can't change stays as it is. */
export async function resizeCamera(camera: MediaStreamTrack, lines: Lines): Promise<void> {
	await camera.applyConstraints(sizeConstraints(lines)).catch(() => {});
}

function videoConstraints(camera: string | undefined, pro = false): MediaTrackConstraints {
	const { fps } = cameraSize(pro ? 720 : 480);
	// Part of a picture with a face in its middle has to have the lines of a whole one.
	const lines = pro || callSettings.current.centre ? 720 : 480;
	return {
		...sizeConstraints(lines, fps),
		...(camera ? { deviceId: { exact: camera } } : { facingMode: 'user' })
	};
}

/** The stream with its camera's picture changed as this device asks: blurred first, then cut. */
async function changed(stream: MediaStream): Promise<MediaStream> {
	const [camera] = stream.getVideoTracks();
	const { blur, centre } = callSettings.current;
	const [first, ...more] = [
		...(blur ? [blurStep] : []),
		...(centre ? [(size: PictureSize) => centreStep(size, () => callSettings.current.signs)] : [])
	];
	if (!camera || !first) return stream;
	try {
		const track = await changedCamera(camera, [first, ...more]);
		return new MediaStream([...stream.getAudioTracks(), track]);
	} catch (error) {
		// Never the sharp room in its place: nothing opens.
		for (const track of stream.getTracks()) track.stop();
		throw error;
	}
}

async function open(wanted: MediaWanted): Promise<MediaStream> {
	const kinds: MediaKind[] = [];
	if (wanted.audio) kinds.push('audio');
	if (wanted.video) kinds.push('video');
	if (!navigator.mediaDevices?.getUserMedia) throw new MediaOpenError('insecure', kinds);
	try {
		const stream = await navigator.mediaDevices.getUserMedia({
			audio: wanted.audio ? await audioConstraints(wanted.mic) : false,
			video: wanted.video ? videoConstraints(wanted.camera, wanted.pro) : false
		});
		return await changed(stream);
	} catch (error) {
		const { name, message } = error instanceof Error ? error : { name: undefined, message: '' };
		throw new MediaOpenError(mediaProblem(name, message), kinds, error);
	}
}

/** What opening gave: the stream, and what went wrong with the camera when it was left out. */
export interface Opened {
	stream: MediaStream;
	/** The camera couldn't be opened, so only the microphone was. */
	cameraProblem?: MediaProblem;
}

/**
 * Opens the microphone, and the camera when wanted. A picked device that is gone falls back to
 * the default; a camera that can't be opened (none, busy, gone) is left out and the microphone
 * opened alone, so the person still gets into the call. Throws MediaOpenError.
 */
export async function openMedia(wanted: MediaWanted): Promise<Opened> {
	try {
		return { stream: await open(wanted) };
	} catch (error) {
		if (!(error instanceof MediaOpenError)) throw error;
		if (error.problem === 'gone' && (wanted.mic || wanted.camera))
			return openMedia({ ...wanted, mic: undefined, camera: undefined });
		const cameraOnly = ['no-device', 'in-use', 'gone'].includes(error.problem);
		if (wanted.video && wanted.audio && cameraOnly) {
			const alone = await open({ ...wanted, video: false });
			return { stream: alone, cameraProblem: error.problem };
		}
		throw error;
	}
}

/** Opens one new track of `kind`, to put in place of one that stopped or a newly picked device. */
export async function openTrack(
	kind: MediaKind,
	device?: string,
	pro?: boolean
): Promise<MediaStreamTrack> {
	const wanted: MediaWanted =
		kind === 'audio'
			? { audio: true, video: false, mic: device }
			: { audio: false, video: true, camera: device, pro };
	const { stream } = await openMedia(wanted);
	const [track] = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
	return track;
}

/** This device's platform, for how to allow the microphone again. */
export function thisPlatform(): CallPlatform {
	return callPlatform(thisBrowser());
}

const WHAT: Record<string, string> = {
	audio: 'microphone',
	video: 'camera',
	both: 'microphone and camera'
};

/** How to allow the microphone or camera again, on each platform. */
function allowSteps(platform: CallPlatform, what: string): string {
	switch (platform) {
		case 'ios-safari':
			return `In Safari, tap the page menu beside the address, then Website Settings, and set the ${what} to Allow.`;
		case 'ios-app':
			return `In the Settings app, open Apps, then Safari, and allow the ${what}. Then reopen this app.`;
		case 'android':
			return `Tap the icon left of the address, then Permissions, and allow the ${what}.`;
		case 'desktop':
			return `Click the icon at the left of the address bar and allow the ${what}.`;
	}
}

/** What went wrong opening `kinds`, and what to do about it, in words for the person. */
export function problemText(
	problem: MediaProblem,
	kinds: MediaKind[],
	platform: CallPlatform
): string {
	const what = WHAT[kinds.length > 1 ? 'both' : (kinds[0] ?? 'audio')];
	switch (problem) {
		case 'denied':
			return `The ${what} is blocked for this site. ${allowSteps(platform, what)} Then join again.`;
		case 'system-denied':
			return platform === 'android'
				? `In the Settings app, open Apps, Chrome, then Permissions, and allow the ${what}.`
				: `This computer blocks the browser from the ${what}. Allow it in the system's privacy settings, then join again.`;
		case 'no-device':
			return `No ${what} was found. You can still listen.`;
		case 'in-use':
			return `Another app is using the ${what}, such as a phone call. Close it, then join again.`;
		case 'gone':
			return `The ${what} you picked is no longer connected.`;
		case 'insecure':
			return `This browser can't use the ${what} here. Open the page in Safari or Chrome.`;
		case 'failed':
			return `The ${what} could not be opened. Join again to try once more.`;
	}
}

/**
 * Tells iOS this page is in a call, so it plays through the earpiece or headset at call volume
 * alongside the microphone ('play-and-record'), and 'auto' again after (Audio Session API,
 * w3c.github.io/audio-session; Safari 16.4+, no other browser yet). Does nothing elsewhere.
 */
export function setCallAudio(inCall: boolean): void {
	const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
	if (!session) return;
	try {
		session.type = inCall ? 'play-and-record' : 'auto';
	} catch {
		// An older Safari that knows the object but not the type: its default still works.
	}
}

/**
 * Whether this site may use the microphone, without asking: 'granted', 'denied' or 'prompt',
 * or undefined where the browser can't say (Permissions API; Safari 16+, MDN). `onChange` hears
 * when the person changes it in the browser's settings.
 */
export async function micPermission(
	onChange?: (state: PermissionState) => void
): Promise<PermissionState | undefined> {
	try {
		const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
		if (onChange) status.addEventListener('change', () => onChange(status.state));
		return status.state;
	} catch {
		return undefined;
	}
}

/** How long to wait for ICE candidates before sending an offer or answer anyway. */
const GATHER_MS = 1500;

/** The offer or answer says where this device is reached from outside, itself or by a relay. */
const REACHABLE = /typ (srflx|relay)/;

/**
 * Once `pc` knows an address others reach it at, or has looked for long enough. Not every
 * address: the call server learns the rest from what this device sends, and on a slow network
 * waiting for all of them took most of GATHER_MS each time (tried on Cloudflare, 2026-12-24).
 */
export function gathered(pc: RTCPeerConnection): Promise<void> {
	const enough = () =>
		pc.iceGatheringState === 'complete' || REACHABLE.test(pc.localDescription?.sdp ?? '');
	if (enough()) return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			pc.removeEventListener('icegatheringstatechange', check);
			pc.removeEventListener('icecandidate', check);
			resolve();
		};
		const check = () => enough() && done();
		pc.addEventListener('icegatheringstatechange', check);
		pc.addEventListener('icecandidate', check);
		const timer = setTimeout(done, GATHER_MS);
	});
}
