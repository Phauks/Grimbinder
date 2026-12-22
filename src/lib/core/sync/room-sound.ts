import { ambienceMix } from '#lib/core/sound/ambience.ts';
import {
	hearsSound,
	isSoundMoment,
	parseSoundOutput,
	type SoundMoment,
	type SoundOutput
} from '#lib/core/sound/soundboard.ts';

/**
 * The Storyteller's sounds played in the room (plan U10, Trevor 2026-10-27: "Soundboard should
 * have options for output (eg device speakers, external speakers, town square, multiple)"):
 * the moments' sounds and those played from the pane's Sounds. The Storyteller's device sends
 * what to play; the room passes it to the Public Town and phones there now and keeps nothing,
 * and each plays its own copy of the sound.
 */

export type TownSoundCommand =
	/**
	 * Plays this sound, cutting off the one playing. `moment` is the game moment it plays for,
	 * whose default sound a device plays when it doesn't have this one's sound pack. With `after`
	 * it waits for the one playing to end (`FOLLOW_AFTER_SECONDS` at most), as a death after Dawn.
	 */
	| { command: 'play'; id: string; moment?: SoundMoment; after?: true }
	/** Stops whatever plays. */
	| { command: 'stop' }
	| { command: 'pause' }
	| { command: 'resume' };

/** The longest sound id kept: a pack's sound, `pack:<pack id>:<sound id>`, 60 characters each. */
const ID_MAX = 126;

/**
 * Whether a value may be a sound's id, the app's own or a pack's; the device playing it knows
 * which sounds it has.
 */
export function isSoundId(value: unknown): value is string {
	return typeof value === 'string' && value.length <= ID_MAX && /^[a-z0-9:-]+$/.test(value);
}

/** A town sound command as anyone sent it; anything malformed is null and ignored. */
export function parseTownSound(raw: unknown): TownSoundCommand | null {
	if (!raw || typeof raw !== 'object') return null;
	const message = raw as Record<string, unknown>;
	switch (message.command) {
		case 'play':
			if (!isSoundId(message.id)) return null;
			return {
				command: 'play',
				id: message.id,
				...(isSoundMoment(message.moment) ? { moment: message.moment } : {}),
				...(message.after === true ? { after: true as const } : {})
			};
		case 'stop':
		case 'pause':
		case 'resume':
			return { command: message.command };
		default:
			return null;
	}
}

/**
 * Which players a sound is for, by member id (Trevor, 2026-12-22: "Player sounds are only heard
 * by the player it affects"): `members` alone hear it, or everyone Play on names but `except`,
 * who hear their own instead.
 */
export interface SoundFor {
	members?: readonly string[];
	except?: readonly string[];
}

const memberIds = (value: unknown): string[] | undefined =>
	Array.isArray(value) ? value.filter((id) => typeof id === 'string') : undefined;

/**
 * Whether a device in the room is sent a sound: as Play on says (`to`; an app that names none
 * reaches the town), and only the players it is for.
 */
export function soundReaches(
	message: { to?: unknown; members?: unknown; except?: unknown },
	device: { role: string; memberId?: string } | null
): boolean {
	const output = parseSoundOutput(message.to) ?? 'town';
	const members = memberIds(message.members);
	if (device?.role === 'town') return !members && hearsSound(output, 'town');
	if (device?.role !== 'player' || !hearsSound(output, 'phones')) return false;
	const id = device.memberId ?? '';
	return members ? members.includes(id) : !memberIds(message.except)?.includes(id);
}

/**
 * The sounds that follow the game, in the public table (Trevor, 2026-10-30: "Do not play audio
 * from storytellers device ... Only play remote on other devices"): the Storyteller's device
 * plays none, so the devices `on` names play the day or night recording and ring when the day
 * timer runs out. Left out by older apps, whose devices then play neither.
 */
export interface PublicSound {
	on: SoundOutput;
	/** The day or night recording playing now, at the Storyteller's level (0 to 1). */
	ambience?: { id: string; level: number };
	/** What the day timer plays when it runs out; left out for none. */
	timerSound?: string;
	/** What a player's own phone plays as they enter or leave a private chat; left out for none. */
	chatEnter?: string;
	chatLeave?: string;
}

/** The sounds in a public table as anyone sent them; undefined when missing or malformed. */
export function parsePublicSound(raw: unknown): PublicSound | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const { on, ambience, timerSound, chatEnter, chatLeave } = raw as Record<string, unknown>;
	const output = parseSoundOutput(on);
	if (!output) return undefined;
	const sound: PublicSound = { on: output };
	if (ambience && typeof ambience === 'object') {
		const { id, level } = ambience as Record<string, unknown>;
		if (
			typeof id === 'string' &&
			ambienceMix(id) &&
			typeof level === 'number' &&
			Number.isFinite(level)
		)
			sound.ambience = { id, level: Math.min(1, Math.max(0, level)) };
	}
	if (isSoundId(timerSound)) sound.timerSound = timerSound;
	if (isSoundId(chatEnter)) sound.chatEnter = chatEnter;
	if (isSoundId(chatLeave)) sound.chatLeave = chatLeave;
	return sound;
}

/** Back to town calls closer together than this are dropped, so phones don't keep ringing. */
export const CALL_TOWN_GAP_MS = 5000;

/** Whether a Back to town call at `now` goes out, given when the last one did. */
export function canCallTown(last: number | undefined, now: number): boolean {
	return last === undefined || now - last >= CALL_TOWN_GAP_MS;
}
