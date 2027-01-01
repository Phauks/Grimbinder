/**
 * The Storyteller's moderation of online play's call (spike, see room-voice.ts; Trevor,
 * 2026-12-17, asked for video and chat to be finished in parallel threads, and this is one: "mute
 * a player, turn off someone's camera, take someone out of the call, and report a camera").
 *
 * Everything here is enforced by the room, never by a phone: the room stops asking Cloudflare's
 * Realtime SFU for a muted person's microphone or a turned-off camera (`allowedTracks`), so
 * nobody receives them even if that phone keeps sending. Someone taken out of the call neither
 * hears nor is heard, can't type in room chat, and can't join again until the Storyteller lets
 * them back. Any phone may report a camera; the report waits for the Storyteller, who turns the
 * camera off or lets it stand, as with reported pictures (room-pictures.ts). Reporters are never
 * shown. It all lasts while the call is on: turning voice off clears it, but for the
 * Storyteller's choices of who can talk in a nomination (`talk`), which the room keeps.
 */
import {
	isTalkChoice,
	isTalkPart,
	talkingNow,
	withTalk,
	type NominationTalk,
	type TalkChoice,
	type TalkingNow,
	type TalkPart
} from './nomination-talk.ts';
import type { NominationVote } from './room-nomination-vote.ts';
import {
	avoids,
	isStoryteller,
	STORYTELLER,
	type MediaKind,
	type VoiceMember
} from './room-voice.ts';
import type { Publication, WantedTrack } from './room-voice-pulls.ts';

/** The room keeps at most this many camera reports waiting. */
export const MAX_CAMERA_REPORTS = 40;

/** One camera, or shared screen, reported by other phones, waiting for the Storyteller. */
export interface CameraReport {
	/** Whose camera. */
	memberId: string;
	/** It is the screen they share (room-screens.ts), not their camera. */
	screen?: true;
	/** The members who reported it, each once. */
	reporters: string[];
	/** Milliseconds since the epoch of the first report. */
	at: number;
}

/** What the Storyteller has done in the call, by member id. */
export interface VoiceModeration {
	/** Their microphone is off for everyone: nobody receives it. */
	muted: string[];
	/** Their camera is off for everyone: nobody receives it. */
	cameraOff: string[];
	/** Out of the call: nothing sent or received, no room chat, no joining again. */
	removed: string[];
	/** Cameras other phones reported. */
	reports: CameraReport[];
	/** Cameras and screens (`reportedAs`) the Storyteller let stand: reporting them again does nothing. */
	allowed: string[];
	/** Who can talk in each part of a nomination (nomination-talk.ts); left out, everyone. */
	talk?: NominationTalk;
}

/** The moderation as it holds now (`moderationNow`); the room never keeps the rest. */
export interface LiveModeration extends VoiceModeration {
	/** The only members heard now, in a nomination under `talk`. */
	heard?: string[];
	/** The same as players, with the part. */
	talking?: TalkingNow;
}

/** One of the Storyteller's switches on a person. */
export type ModerationAction = 'mute' | 'camera' | 'remove';

export function newModeration(): VoiceModeration {
	return { muted: [], cameraOff: [], removed: [], reports: [], allowed: [] };
}

/** What is left of the moderation once the call is off: who can talk in nominations alone. */
export function afterCall(mod: VoiceModeration | undefined): VoiceModeration | undefined {
	return mod?.talk && { ...newModeration(), talk: mod.talk };
}

/** The moderation while `vote` is open, or not; `seatOf` says where each member sits. */
export function moderationNow(
	mod: VoiceModeration | undefined,
	vote:
		Pick<NominationVote, 'nominator' | 'nominee' | 'counted' | 'defending' | 'outcome'> | undefined,
	seatOf: Readonly<Record<string, string>>
): LiveModeration | undefined {
	// Once its votes are in, everyone can talk again.
	const talking = vote && !vote.outcome && talkingNow(mod?.talk, vote);
	if (!mod || !talking) return mod;
	const speaking: readonly string[] = talking.seats;
	const heard = Object.keys(seatOf).filter((member) => speaking.includes(seatOf[member]));
	return { ...mod, talking, heard: [STORYTELLER, ...heard] };
}

/** What a report of `who`'s camera, or of the `screen` they share, is known by. */
export const reportedAs = (who: string, screen?: boolean) => (screen ? `screen:${who}` : who);

/** `who` shares another screen: one let stand before says nothing of this one. */
export function newScreenOf(mod: VoiceModeration, who: string): VoiceModeration {
	const key = reportedAs(who, true);
	if (!mod.allowed.includes(key)) return mod;
	return { ...mod, allowed: mod.allowed.filter((id) => id !== key) };
}

const isMember = (members: readonly VoiceMember[], who: string) =>
	members.some((m) => m.memberId === who);

/** Whether `who` moderates the call: the Storyteller, or a group's owner in its voice channel. */
export const runsCall = (members: readonly VoiceMember[], who: string) =>
	isStoryteller(who) || members.some((m) => m.memberId === who && m.runs === true);

function listOf(mod: VoiceModeration, action: ModerationAction): string[] {
	if (action === 'mute') return mod.muted;
	if (action === 'camera') return mod.cameraOff;
	return mod.removed;
}

function withList(mod: VoiceModeration, action: ModerationAction, list: string[]): VoiceModeration {
	if (action === 'mute') return { ...mod, muted: list };
	if (action === 'camera') return { ...mod, cameraOff: list };
	return { ...mod, removed: list };
}

/**
 * The Storyteller turns `action` on or off for `who`: mutes them, turns their camera off, or
 * takes them out of the call (`on`), or undoes it. Turning a camera off settles its reports, and
 * those of a screen they share, which stops with it.
 * Only room members; whoever runs the call can't be moderated. Unchanged when nothing changes.
 */
export function moderate(
	mod: VoiceModeration,
	members: readonly VoiceMember[],
	who: string,
	action: ModerationAction,
	on: boolean
): VoiceModeration {
	if (runsCall(members, who)) return mod;
	const list = listOf(mod, action);
	if (list.includes(who) === on) return mod;
	if (on && !isMember(members, who)) return mod;
	const next = withList(mod, action, on ? [...list, who] : list.filter((id) => id !== who));
	if (action === 'camera' && on) {
		return { ...next, reports: next.reports.filter((r) => r.memberId !== who) };
	}
	return next;
}

/**
 * `reporter` reports `who`'s camera, or the `screen` they share. Nothing changes for their own camera, the Storyteller's, a
 * camera already off or let stand, a second report from the same phone, or a full list.
 */
export function reportCamera(
	mod: VoiceModeration,
	members: readonly VoiceMember[],
	reporter: string,
	who: unknown,
	at: number,
	screen?: boolean
): VoiceModeration {
	if (typeof who !== 'string' || who === reporter || isStoryteller(who)) return mod;
	if (!isMember(members, reporter) || !isMember(members, who)) return mod;
	const key = reportedAs(who, screen);
	if (mod.cameraOff.includes(who) || mod.removed.includes(who) || mod.allowed.includes(key))
		return mod;
	const old = mod.reports.find((r) => reportedAs(r.memberId, r.screen) === key);
	if (old?.reporters.includes(reporter)) return mod;
	if (!old && mod.reports.length >= MAX_CAMERA_REPORTS) return mod;
	const report: CameraReport = old
		? { ...old, reporters: [...old.reporters, reporter] }
		: { memberId: who, ...(screen && { screen: true as const }), reporters: [reporter], at };
	const reports = old ? mod.reports.map((r) => (r === old ? report : r)) : [...mod.reports, report];
	return { ...mod, reports };
}

/**
 * The Storyteller lets a reported camera stand: its reports are done with, and it can't be
 * reported again while the call lasts. (Turning it off is `moderate(..., 'camera', true)`.)
 */
export function allowCamera(mod: VoiceModeration, who: unknown, screen?: boolean): VoiceModeration {
	if (typeof who !== 'string') return mod;
	const key = reportedAs(who, screen);
	const reports = mod.reports.filter((r) => reportedAs(r.memberId, r.screen) !== key);
	if (reports.length === mod.reports.length) return mod;
	return {
		...mod,
		reports,
		allowed: [...new Set([...mod.allowed, key])]
	};
}

/** Whether `who` is out of the call. */
export function isRemoved(mod: VoiceModeration | undefined, who: string): boolean {
	return mod?.removed.includes(who) ?? false;
}

/**
 * Whether the Storyteller lets `listener` receive `speaker`'s `kind` of media at all. The room
 * asks this on top of who would hear whom (room-voice.ts `receives`).
 */
export function moderationAllows(
	mod: LiveModeration | undefined,
	listener: string,
	speaker: string,
	kind: MediaKind
): boolean {
	if (!mod) return true;
	if (mod.removed.includes(listener) || mod.removed.includes(speaker)) return false;
	if (kind === 'video') return !mod.cameraOff.includes(speaker);
	return !mod.muted.includes(speaker) && (mod.heard?.includes(speaker) ?? true);
}

/** The tracks in `wanted` that the Storyteller lets `listener` receive. */
export function allowedTracks(
	mod: LiveModeration | undefined,
	publications: Readonly<Record<string, Publication>>,
	listener: string,
	wanted: readonly WantedTrack[]
): WantedTrack[] {
	if (!mod) return [...wanted];
	return wanted.filter((t) => {
		const kind = publications[t.speaker]?.tracks.find((p) => p.name === t.track)?.kind;
		return kind !== undefined && moderationAllows(mod, listener, t.speaker, kind);
	});
}

/** What the Storyteller's device is shown of one camera report: never who sent it. */
export interface CameraReportView {
	memberId: string;
	/** It is the screen they share, not their camera. */
	screen?: true;
	count: number;
	at: number;
}

/**
 * What a device is told. A player learns the room's setting and what was done to them; the Storyteller sees
 * every switch and the waiting reports, oldest first.
 */
export interface ModerationView {
	muted?: true;
	cameraOff?: true;
	removed?: true;
	/** During a nomination: the only members heard, which everyone sees on the seats. */
	heard?: string[];
	/** The same as players, with the part, which everyone sees over the vote. */
	talking?: TalkingNow;
	/** Others are talking in a nomination, so this device isn't heard for now. */
	quiet?: true;
	/** The Storyteller's choices for nominations, which players see too (Trevor, 2026-12-23). */
	talk?: NominationTalk;
	/** The Storyteller's only. */
	all?: Pick<VoiceModeration, 'muted' | 'cameraOff' | 'removed'>;
	/** The Storyteller's only. */
	reports?: CameraReportView[];
}

export function moderationView(
	mod: LiveModeration | undefined,
	members: readonly VoiceMember[],
	viewer: string
): ModerationView {
	const m: LiveModeration = mod ?? newModeration();
	const nomination = {
		...(m.heard && { heard: m.heard }),
		...(m.talking && { talking: m.talking }),
		...(m.talk && { talk: m.talk })
	};
	if (runsCall(members, viewer)) {
		const met = (ids: string[]) => ids.filter((id) => !avoids(members, viewer, id));
		return {
			...nomination,
			all: { muted: met(m.muted), cameraOff: met(m.cameraOff), removed: met(m.removed) },
			reports: m.reports
				.filter((r) => isMember(members, r.memberId))
				.sort((a, b) => a.at - b.at)
				.map(({ memberId, screen, reporters, at }) => ({
					memberId,
					...(screen && { screen }),
					count: reporters.length,
					at
				}))
		};
	}
	const view: ModerationView = { ...nomination };
	if (m.heard && !m.heard.includes(viewer)) view.quiet = true;
	if (m.muted.includes(viewer)) view.muted = true;
	if (m.cameraOff.includes(viewer)) view.cameraOff = true;
	if (m.removed.includes(viewer)) view.removed = true;
	return view;
}

/** What the Storyteller holds against one member, read from the Storyteller's view. */
export interface Held {
	muted: boolean;
	cameraOff: boolean;
	removed: boolean;
}

export function heldOf(view: ModerationView, member: string): Held {
	const all = view.all;
	return {
		muted: all?.muted.includes(member) ?? false,
		cameraOff: all?.cameraOff.includes(member) ?? false,
		removed: all?.removed.includes(member) ?? false
	};
}

/** The marks on a member's face: what the Storyteller holds, and not being heard for now. */
export function marksOf(view: ModerationView, member: string): Pick<Held, 'muted' | 'cameraOff'> {
	const { muted, cameraOff } = heldOf(view, member);
	return { muted: muted || (view.heard && !view.heard.includes(member)) === true, cameraOff };
}

/** Moderation messages, on the room socket beside the call's own (room-voice-protocol.ts). */
export type ModerationClientMessage =
	/** The Storyteller's: turn `action` on or off for `member`. */
	| { type: 'voice-moderate'; member: string; action: ModerationAction; on: boolean }
	/** The Storyteller's: who can talk in a part of a nomination; no choice is everyone. */
	| { type: 'voice-nomination-talk'; part: TalkPart; choice?: TalkChoice }
	/** The Storyteller's: let a reported camera, or `screen`, stand. */
	| { type: 'voice-camera-allow'; member: string; screen?: true }
	/** Anyone's: report `member`'s camera, or the `screen` they share, to the Storyteller. */
	| { type: 'voice-camera-report'; member: string; screen?: true };

export type ModerationServerMessage = { type: 'voice-moderation'; view: ModerationView };

const ACTIONS: readonly string[] = ['mute', 'camera', 'remove'] satisfies ModerationAction[];
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;

/** A moderation message from a device, checked; `null` when it isn't one or is malformed. */
export function parseModerationMessage(raw: unknown): ModerationClientMessage | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const m = raw as Record<string, unknown>;
	if (m.type === 'voice-nomination-talk') {
		const { type, part, choice } = m;
		if (!isTalkPart(part)) return null;
		if (choice === undefined) return { type, part };
		return isTalkChoice(part, choice) ? { type, part, choice } : null;
	}
	if (!isId(m.member)) return null;
	switch (m.type) {
		case 'voice-moderate':
			return typeof m.action === 'string' && ACTIONS.includes(m.action) && typeof m.on === 'boolean'
				? {
						type: 'voice-moderate',
						member: m.member,
						action: m.action as ModerationAction,
						on: m.on
					}
				: null;
		case 'voice-camera-allow':
		case 'voice-camera-report':
			return {
				type: m.type,
				member: m.member,
				...(m.screen === true && { screen: true as const })
			};
		default:
			return null;
	}
}

/**
 * The moderation `message` from `sender` applied: only the Storyteller moderates and allows;
 * anyone in the room reports. Unchanged when not allowed.
 */
export function applyModeration(
	mod: VoiceModeration,
	members: readonly VoiceMember[],
	sender: string,
	message: ModerationClientMessage,
	now: number
): VoiceModeration {
	const st = runsCall(members, sender);
	switch (message.type) {
		case 'voice-moderate':
			return st ? moderate(mod, members, message.member, message.action, message.on) : mod;
		case 'voice-nomination-talk': {
			if (!st || mod.talk?.[message.part] === message.choice) return mod;
			const { talk: was, ...rest } = mod;
			const talk = withTalk(was, message.part, message.choice);
			return talk ? { ...rest, talk } : rest;
		}
		case 'voice-camera-allow':
			return st ? allowCamera(mod, message.member, message.screen) : mod;
		case 'voice-camera-report':
			return st ? mod : reportCamera(mod, members, sender, message.member, now, message.screen);
	}
}
