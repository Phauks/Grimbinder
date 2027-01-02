/** The room's part in sharing a screen in the call (core/sync/room-screens.ts has the rules). */
import {
	mayShareScreen,
	screenOf,
	settleScreen,
	startScreen,
	stopScreen
} from '../src/lib/core/sync/room-screens.ts';
import type { VoiceModeration } from '../src/lib/core/sync/room-voice-moderation.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import { SCREEN, type Publication } from '../src/lib/core/sync/room-voice-pulls.ts';
import {
	isStoryteller,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';

type ScreenMessage = Extract<VoiceClientMessage, { type: 'voice-screen' }>;

export const isScreenMessage = (message: VoiceClientMessage): message is ScreenMessage =>
	message.type === 'voice-screen';

/** The Storyteller turned off their camera or took them out of the call: no screen of theirs either. */
const heldBack = (mod: VoiceModeration | undefined, who: string) =>
	!!mod && (mod.cameraOff.includes(who) || mod.removed.includes(who));

/** `voice` with the shared screen stopped once its owner may not share it, or has moved. */
export function settledScreen(
	voice: VoiceState,
	roster: readonly VoiceMember[],
	mod: VoiceModeration | undefined
): VoiceState {
	const { screen } = voice;
	return screen && heldBack(mod, screen) ? stopScreen(voice, screen) : settleScreen(voice, roster);
}

/** What `speaker`'s device is told of shared screens. */
export function screenView(
	voice: VoiceState,
	roster: readonly VoiceMember[],
	mod: VoiceModeration | undefined,
	speaker: string
): Pick<Extract<VoiceServerMessage, { type: 'voice-view' }>, 'screens' | 'mayShare' | 'screen'> {
	if (!voice.screens) return {};
	const screen = screenOf(voice, roster, speaker);
	const may = !heldBack(mod, speaker) && mayShareScreen(voice, roster, speaker);
	return {
		screens: true as const,
		...(may && { mayShare: true as const }),
		...(screen && !heldBack(mod, screen) && { screen })
	};
}

/**
 * The call after `speaker`'s screen message, with what each device sends (`pubs`) following it;
 * `undefined` when they may not.
 */
export function screenChange(
	voice: VoiceState,
	roster: readonly VoiceMember[],
	mod: VoiceModeration | undefined,
	pubs: Readonly<Record<string, Publication>>,
	speaker: string,
	message: ScreenMessage
): VoiceState | undefined {
	const next = changed(voice, roster, mod, pubs, speaker, message);
	if (next) markScreen(pubs, next.screen);
	return next;
}

/** Marks in `pubs` that `who` sends their screen and nobody else does. */
export function markScreen(
	pubs: Readonly<Record<string, Publication>>,
	who: string | undefined
): void {
	for (const [id, pub] of Object.entries(pubs)) {
		if (id !== who) delete pub.screenOn;
		else {
			pub.screenOn = true;
			delete pub.empty?.[SCREEN];
		}
	}
}

function changed(
	voice: VoiceState,
	roster: readonly VoiceMember[],
	mod: VoiceModeration | undefined,
	pubs: Readonly<Record<string, Publication>>,
	speaker: string,
	message: ScreenMessage
): VoiceState | undefined {
	const who = message.member ?? speaker;
	// Only whoever runs the room acts on someone else's, and only to stop it.
	if (who !== speaker && (!isStoryteller(speaker) || message.on)) return undefined;
	if (!message.on) return stopScreen(voice, who);
	const sends = pubs[who]?.tracks.some((track) => track.name === SCREEN);
	if (!sends || heldBack(mod, who)) return undefined;
	return startScreen(voice, roster, who);
}
