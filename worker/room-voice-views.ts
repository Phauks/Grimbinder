/** What each device in a room's call is told of it: who is where, and what it may send. */
import { cantSend, voiceView, type VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { canReact, reactionsOn } from '../src/lib/core/sync/room-reactions.ts';
import { withTalksView } from '../src/lib/core/sync/room-voice-talks.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { shownOf } from './room-voice-roster.ts';
import { canChat, canSpectatorChat, messageable } from '../src/lib/core/sync/room-chat.ts';
import { loadModeration } from './room-voice-moderation.ts';
import { callHostId } from './call-host.ts';
import { screenView } from './room-screens.ts';
import { tellPages } from './room-stream.ts';
import { proPayer } from './room-pro.ts';
import { send, voiceSockets } from './room-voice-sockets.ts';
import { callTowns, heardIn, speakerTown } from './room-voice-towns.ts';

/** Tells every voice socket what it may know of the voice room. */
export async function tellViews(
	ctx: DurableObjectState,
	call: VoiceState | undefined,
	whole: RoomState
): Promise<void> {
	const onHost = callHostId(ctx) !== undefined;
	const paid = (await proPayer(ctx)) !== undefined;
	const mod = call?.screens ? await loadModeration(ctx) : undefined;
	const towns = callTowns(whole);
	await tellPages(ctx, whole, call);
	const sockets = voiceSockets(ctx).map((s) => ({ ...s, at: speakerTown(ctx, whole, s.speaker) }));
	for (const { ws, speaker, at } of sockets) {
		const { town, room, roster } = towns[at];
		const voice = heardIn(call, town);
		const keeps = keepsPrivateChat(room);
		const shown = shownOf(room, speaker);
		if (!voice) {
			send(ws, { type: 'voice-view', on: false, ...shown, you: speaker });
			continue;
		}
		const view = withTalksView(voiceView(voice, roster, speaker), voice, roster, speaker);
		// In a slow game, people who are away get it when they come back.
		const away = keeps ? room.members.map((m) => m.memberId) : [];
		const here = sockets.filter((other) => other.at === town).map((other) => other.speaker);
		const everyone = [...new Set([...here, ...away])];
		const privateTo = messageable(voice, roster, speaker, everyone);
		const unsent = cantSend(voice, roster, speaker);
		send(ws, {
			type: 'voice-view',
			on: true,
			view,
			...shown,
			you: speaker,
			...(canChat(voice, roster, speaker) && { chat: true as const }),
			...(canReact(voice, roster, speaker) && { react: true as const }),
			...(!reactionsOn(voice) && { noReactions: true as const }),
			...screenView(voice, roster, mod, speaker),
			...(voice.noVoice && { noVoice: true as const }),
			...(voice.noVideo && { noVideo: true as const }),
			...(voice.noChat && { noChat: true as const }),
			...(voice.external && { external: true as const }),
			...(voice.discord && { discord: voice.discord }),
			...(unsent.length > 0 && { cantSend: unsent }),
			...((onHost || paid) && { pro: true as const }),
			...(paid && { paid: true as const }),
			...(onHost && { onHost: true as const }),
			...(canSpectatorChat(voice, roster, speaker) && { spectatorChat: true as const }),
			...(privateTo.length > 0 && { privateTo }),
			...(keeps && { keepsChat: true as const })
		});
	}
}
