/**
 * The Storyteller's device's call in the room it hosts, for a game played from its file: the
 * Grimoire (GrimoirePage), and the narrator of a game the app runs (NarratorPage). It rides the
 * room's own socket (features/voice) and talks as the game says; none in an app frame, which
 * never opens a room. Call it while a component starts, as it runs effects for as long as that
 * component is shown.
 */
import { untrack } from 'svelte';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { keptFromSpeaking } from '#lib/core/rules/day/kept-from.ts';
import { chosenRules } from '#lib/core/sync/night-talk.ts';
import type { Communication } from '#lib/core/sync/room-voice.ts';
import { twoWay } from '#lib/core/sync/storyteller-chat.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { gameModeOf } from '#lib/features/modes/game-mode.ts';
import { tellFollowed } from '#lib/features/voice/chat/followed-chats.svelte.ts';
import { HostDesk } from '#lib/features/voice/chat/storyteller-desk.svelte.ts';
import { followGameCall, type GameCall } from '#lib/features/voice/game-call.svelte.ts';
import { keepRecordingTimeline } from '#lib/features/voice/recording-timeline.svelte.ts';
import { watchModeration } from '#lib/features/voice/moderation/moderation-notices.svelte.ts';
import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
import { roomHost } from './host.svelte.ts';

/**
 * `open` is the game on this device's screen, once it has opened. `switches`: this screen has no
 * Storyteller's pane, so the shared one (TableGameScreen) is told this device runs the room.
 * `sample`: the Features page's frame has a made-up call in its place.
 */
export function followHostCall(
	open: () => OpenGame | undefined,
	{
		switches = false,
		sample
	}: { switches?: boolean; sample?: () => { sample: () => VoiceCall } | undefined } = {}
): GameCall {
	const host = roomHost();
	const desk = new HostDesk(
		host.inbox,
		() => host.members.map((m) => m.memberId),
		() => host.code
	);
	const gameCall = followGameCall(
		() => {
			const made = sample?.();
			if (made) return made;
			const socket = host.framed ? undefined : host.voiceSocket;
			return socket && host.code
				? { socket, code: host.code, desk, ...(switches && { switches: socket }) }
				: undefined;
		},
		'host',
		() => host.listing.current?.rules && { rules: host.listing.current.rules },
		() => {
			const game = open()?.game.gameId;
			return { game, phase: game ? host.phase.forPlayers(game) : undefined };
		},
		() => host.waiting
	);
	/** The game file's own parts, which say how the call and the chats go. */
	const ruleset = $derived(rulesetOf(open()?.game.script));
	// The Storyteller chat goes one way or both as the game says, at a table or online (with
	// voice, video or chat on); the room is told whenever that changes or it reconnects.
	$effect(() => {
		desk.twoWay = twoWay(ruleset.communication, !!gameCall.main?.view);
		if (host.status === 'open') host.inbox.setTwoWay(desk.twoWay);
	});
	// Someone may run an online game while its Storyteller is away (host.online). Kept while the
	// call reconnects, as the game is no less online for it.
	$effect(() => {
		const call = gameCall.main;
		if (host.status === 'open' && call && call.status !== 'connecting') host.online = !!call.view;
	});
	// The room's call talks as the game says (its communication part), and keeps a game's dead
	// silent when its death part says they may not speak (Werewolf), and a player a reminder keeps
	// from speaking today; sent again on reconnect. The Storyteller's choices go over the game's
	// (Room Settings, Trevor 2026-12-23), and over its mode's and special rules'. The room holds them with only chat on, and
	// with no call service.
	const callRules = $derived.by(() => {
		const call = gameCall.main;
		if (!call || !(call.on || call.chatOn) || call.status === 'connecting') return '';
		const game = open();
		return JSON.stringify({
			rules: game
				? chosenRules(
						ruleset.communication,
						gameSettings.of(game.game.gameId),
						gameModeOf(game.game)?.setup.privateMessages?.kind
					)
				: ruleset.communication,
			deadSpeak: ruleset.death.speak,
			silentSeats: game ? keptFromSpeaking(game.game, game.characters) : []
		});
	});
	$effect(() => {
		if (!callRules) return;
		const { rules, deadSpeak, silentSeats } = JSON.parse(callRules) as {
			rules: Communication;
			deadSpeak: boolean;
			silentSeats: string[];
		};
		untrack(() =>
			gameCall.main?.control({
				type: 'voice-communication',
				rules,
				...(deadSpeak ? {} : { deadSpeak: false }),
				...(silentSeats.length > 0 ? { silentSeats } : {})
			})
		);
	});
	// Captions here spell the script's characters right.
	$effect(() => {
		gameCall.spelling = [...(open()?.characters.values() ?? [])].map((c) => c.name);
	});
	tellFollowed(
		() => gameCall.main,
		() => host.spectators.follows
	);
	watchModeration(() => gameCall.call);
	// A recording of the call gets the game's timeline beside its voices.
	keepRecordingTimeline(
		() => gameCall.main,
		() => open()?.session.log
	);
	return gameCall;
}
