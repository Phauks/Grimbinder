/**
 * This device's call in the game on its screen (online play, Trevor 2026-12-17: "i meant actual
 * in-game"): the Storyteller's in the room they host, a player's in the room they joined. It
 * rides that room's own socket (VoiceCall), and goes on from one screen to the next (held-call.ts).
 */
import { getContext, setContext, untrack } from 'svelte';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import { isStoryteller, TOWN } from '#lib/core/sync/room-voice.ts';
import {
	addMoment,
	heardLine,
	transcriptPhase,
	type Moment
} from '#lib/core/transcribe/transcript.ts';
import { callFaces, seatFaces, type CallFace } from './call-faces.ts';
import { callAge } from './call-age.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import { CallVolumes } from './call-volumes.svelte.ts';
import { captionsHere } from './captions/captions-model.svelte.ts';
import { followCaptions } from './captions/follow-captions.svelte.ts';
import { facesOf } from './faces-of.ts';
import { callFloat } from './float/call-float.svelte.ts';
import { setupClosed } from './setup-closed.svelte.ts';
import { heardLines } from './heard-lines.svelte.ts';
import { PushToTalk } from './push-to-talk.svelte.ts';
import type { HostWaiting } from '#lib/features/room/host-waiting.svelte.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
import type { RoomConduct } from './chat/conversations.ts';
import type { VoiceCall, VoiceSocket } from './voice-call.svelte.ts';
import { holdCall, letGoOfCall } from './held-call.ts';
import { placeLayers } from './places/place-looks.svelte.ts';
import { awaySeats, placeOf } from './places/where.ts';
import { talkNow } from './talks/talk-now.ts';
import type { StorytellerDesk } from './chat/storyteller-desk.svelte.ts';
import { followChats } from './chat/followed-chats.svelte.ts';

const NONE: ReadonlyMap<string, CallFace> = new Map();
const NOBODY: ReadonlySet<string> = new Set();

/** What a group's voice channel adds to its call here (features/voice-channels). */
export interface InChannel {
	/** This person has yet to say that they are old enough for a camera there. */
	readonly asksAge: boolean;
	/** Asks them, then turns their camera on. */
	askCamera(): Promise<void>;
	/** Tells the app's admins of someone, whose camera stops coming here: no Storyteller judges it. */
	report(speaker: string): void;
}

export class GameCall {
	/** The room's own call; a waiting phone's is the waiting room's. */
	main = $state.raw<VoiceCall>();
	/** On the Storyteller's device, the waiting room's call beside it, while it is on. */
	waiting = $state.raw<VoiceCall>();
	/** The Storyteller is in the waiting room, so their voice and camera are there. */
	inside = $state(false);
	/** The call this device talks in now. */
	readonly call = $derived(this.inside && this.waiting ? this.waiting : this.main);
	/** A player's room, where their name is set (their face's name opens it); none for the Storyteller. */
	player = $state.raw<RoomPlayer>();
	/**
	 * This device turns the call on and off in a game with no Storyteller: it opened the room.
	 * (The Storyteller always does: CallView.)
	 */
	holdsSwitches = $state(false);
	/** The call is a group's voice channel's, not a game's. */
	channel = $state.raw<InChannel>();
	/** Voice and video set-up is open (CallSetup). */
	setupOpen = $state(false);
	/**
	 * This device stays out of the call until its set-up is done: its first call, which also asks
	 * someone with no account their age (not a spectator who only listens, with nothing to set up),
	 * or a player's yes to a call on someone's own computer (CallRoute).
	 */
	readonly needsSetup = $derived(
		!!this.call?.linked &&
			this.call.status === 'ready' &&
			!this.call.moderation.removed &&
			(this.call.route.asks ||
				(this.call.maySend && !callAge.checking && (!callSettings.current.ready || callAge.needed)))
	);
	/** How loud each person is on this device; none without a call. */
	volumes = $state.raw<CallVolumes>();
	/** Push to talk on this device, whether or not it is on. */
	readonly talk = new PushToTalk(() => this.call);
	/** The rules of conduct this device goes by in the room, when it has any (its chats show them). */
	readonly conduct: RoomConduct | undefined;
	/** The screen has faces on its people only (the open table), whatever this device chose elsewhere. */
	onPeople = $state(false);
	/** Each seated face, yours too, by its seat, while the call is on and shown On the seats. */
	readonly onSeats = $derived(
		this.call?.on && (this.onPeople || callSettings.current.view === 'seats')
			? seatFaces(callFaces(facesOf(this.call), true))
			: NONE
	);
	/** The seats whose player's connection is slow, while the call is on (their name's mark). */
	readonly slowSeats: readonly string[] = $derived(
		this.call?.on ? this.call.slow.flatMap((id) => this.call?.seats[id] ?? []) : []
	);
	/** Somebody's camera is coming here now. */
	readonly showsCameras = $derived(!!this.call?.remote.some((media) => media.kind === 'video'));
	/** The private talk this device is in, while the call is on. */
	readonly privateTalk = $derived(
		this.call?.on ? talkNow(this.call.view, this.call.you) : undefined
	);
	/** The place this device went to, out of Town, while the call is on. */
	readonly place = $derived(this.call?.on ? placeOf(this.call.view, this.call.you) : undefined);
	/** That place's own background, which the board takes on while this device is in it. */
	readonly placeLook = $derived(placeLayers(this.call?.code, this.place?.look));
	/** The seats of people in a place or a private talk this device isn't in, marked on the board. */
	readonly awaySeats = $derived(this.call?.on ? awaySeats(this.call) : NOBODY);
	/**
	 * A shared screen shows in the middle of the board here, where the board has room for it. In a
	 * private talk or a place it is over the board, as the talk's own buttons are in the middle.
	 */
	readonly screenInMiddle = $derived(
		!!this.call?.screen.shown &&
			callSettings.current.screen === 'middle' &&
			!this.privateTalk &&
			!this.place
	);
	/** This call can be captioned: it is on, and this browser can. */
	readonly captionable = $derived(!!this.call?.on && captionsHere());
	/** The game's own names for captions to spell right, such as its script's characters. */
	spelling = $state.raw<readonly string[]>([]);
	/** The captions strip has a place on the screen: this device reads them, in a call that can. */
	readonly captioned = $derived(this.captionable && callSettings.current.captions);
	/** The seats the Storyteller talks with privately, as this device was told (`voice-call`). */
	readonly talkingSeats = $derived(
		this.call?.view?.call?.flatMap((id) => this.call?.seats[id] ?? []) ?? []
	);

	constructor(conduct: () => RoomConduct | undefined) {
		this.conduct = $derived(conduct());
	}
}

/** The game on the room's table, and where it is up to. */
export interface TableNow {
	game?: string;
	phase?: PlayersPhase;
}

/** The table as a player's device was told of it. */
function tableOf(player: RoomPlayer | undefined): TableNow {
	const view = player?.view;
	return { game: view?.party?.gameId ?? view?.gameId, phase: view?.public?.now };
}

/**
 * The Transcript of `held`'s call: each line this device hears while its owner has it on, with
 * the night or day and whether it was said in private, both as they were when it was said. Never
 * what is said in a waiting room or a group's voice channel, which are no part of a game.
 */
function writeTranscript(held: GameCall, table: () => TableNow): void {
	const own = $derived(held.main?.waitingRoom || held.channel ? undefined : held.main);
	const game = $derived(table().game);
	const phase = $derived(JSON.stringify(transcriptPhase(table().phase) ?? null));
	const inPrivate = $derived.by(() => {
		const { view, you } = own ?? {};
		if (!view) return false;
		// By day everyone is told whom the Storyteller talks with; only those in it hear it.
		return (
			view.called === true || view.here !== TOWN || (isStoryteller(you) && !!view.call?.length)
		);
	});
	let moments: Moment[] = [];
	$effect(() => {
		const said = JSON.parse(phase) as Moment['phase'] | null;
		moments = addMoment(moments, { at: Date.now(), ...(said && { phase: said }), inPrivate });
	});
	$effect(() => {
		const call = own;
		if (!call?.code) return;
		const { code } = call;
		const playing = game;
		untrack(() => {
			// The captions strip starts a new game empty too, as the privacy page says of both.
			if (heardLines.follow(code, playing)) call.captions.lines = [];
		});
		call.captions.onLine = (line) => {
			if (!callSettings.current.transcript) return;
			heardLines.add(code, heardLine(line, call.names[line.speaker] ?? '', moments));
		};
	});
}

const KEY = Symbol('game-call');

/**
 * Follows the room `socket` (with its code): a call while there is one, a new one when it changes (a Room transfer), none
 * once it goes; `conduct` is the room's rules for its chats, and `table` the game on its table, for a
 * Storyteller (a player's device is told). Call from a component's setup; its descendants find it with `gameCallOf`.
 */
export function followGameCall(
	socket: () =>
		| {
				socket: VoiceSocket;
				code: string;
				player?: RoomPlayer;
				desk?: StorytellerDesk;
				/** The room's own socket, on the device that opened it while it also plays (a party game). */
				switches?: VoiceSocket;
				/** Nobody in the room is its Storyteller in the call: a party game, or the Room. */
				noStoryteller?: boolean;
				/** It is a group's voice channel. */
				channel?: InChannel;
				/** This phone waits to be let in: the call is the waiting room's. */
				waitingRoom?: boolean;
		  }
		| { sample: () => VoiceCall }
		| undefined,
	role: 'host' | 'player',
	conduct: () => RoomConduct | undefined,
	table?: () => TableNow,
	/** The waiting room of the room this device runs. */
	waiting: () => HostWaiting | undefined = () => undefined
): GameCall {
	const held = new GameCall(conduct);
	setContext(KEY, held);
	$effect(() => {
		const current = socket();
		if (!current) return;
		// The Features page's call, which has no room behind it.
		if ('sample' in current) {
			const call = untrack(current.sample);
			held.main = call;
			return () => {
				call.stop();
				if (held.main === call) held.main = undefined;
			};
		}
		const call = untrack(() =>
			holdCall(current.socket, role, current.code, current.switches, current.waitingRoom)
		);
		// The Storyteller chat, which the room keeps, in the same chat screen.
		call.desk = current.desk;
		call.noStoryteller = !!current.noStoryteller;
		held.main = call;
		held.player = current.player;
		held.channel = current.channel;
		held.holdsSwitches = !!current.switches;
		held.volumes = new CallVolumes(current.code);
		const leaveFloat = untrack(() => callFloat.follow(held));
		return () => {
			leaveFloat();
			letGoOfCall(call);
			if (held.main === call) held.main = undefined;
		};
	});
	// The Storyteller's device has the waiting room's call beside the room's, each with its own
	// chats, and talks in one of them at a time.
	$effect(() => {
		const main = held.main;
		const room = waiting();
		if (!main || !room?.on) return;
		const call = untrack(() => holdCall(room.voiceSocket, 'host', main.code, undefined, true));
		call.beside = main;
		main.beside = call;
		held.waiting = call;
		return () => {
			// The next screen may have it already.
			if (letGoOfCall(call)) main.beside = undefined;
			held.waiting = undefined;
		};
	});
	$effect(() => {
		held.inside = !!waiting()?.inside;
	});
	let talkedIn: VoiceCall | undefined;
	$effect(() => {
		const call = held.call;
		untrack(() => {
			if (talkedIn && talkedIn !== call && talkedIn.wanted) talkedIn.leave();
		});
		talkedIn = call;
	});
	// With voice in the room's call, people are apart: a player's device plays the night sound too.
	$effect(() => {
		const { main, player } = held;
		const apart = !!main && (main.room.voice || main.external);
		untrack(() => player?.sounds.hearApart(apart));
	});
	// Push to talk: silent from before it joins, and each time it comes on, until held.
	$effect(() => held.talk.follow());
	$effect(() => {
		// Turned off while held (the Storyteller muted them, the call dropped): let go.
		if (!held.talk.ready) untrack(() => held.talk.hold(false));
	});
	$effect(() => untrack(() => held.talk.listen()));
	// In the room is in the call, whenever the game has it on (Trevor, 2026-12-17: "leave the
	// call doesn't seem like a necessary thing. Because you would just leave the room"): no Join.
	// The microphone and camera start as this device last left them (CallControls).
	$effect(() => {
		const call = held.call;
		if (!call?.linked || call.status !== 'ready' || call.moderation.removed) return;
		if (call.maySend && callAge.checking) return;
		if (held.needsSetup) return;
		// Everyone comes into a voice channel with both off.
		const { mic, camera } = untrack(() =>
			held.channel ? { mic: false, camera: false } : callSettings.current
		);
		void call.join({ mic: mic || untrack(() => held.talk.on), camera });
	});
	// The set-up opens by itself once in each room; closed unanswered, it waits to be opened.
	$effect(() => {
		if (held.needsSetup && !setupClosed.in(held.call?.code)) held.setupOpen = true;
	});
	// Going into a private chat, by day or called by the Storyteller, and out of it, has the
	// player's own sounds (a sound designer's list, 2026-12-22).
	let inChat = false;
	$effect(() => {
		const call = held.call;
		const view = call?.on ? call.view : undefined;
		const now = !!view && (view.called === true || view.here !== TOWN);
		if (now === inChat) return;
		inChat = now;
		if (view) untrack(() => held.player?.sounds.privateChat(now));
	});
	followChats(held);
	writeTranscript(held, table ?? (() => tableOf(held.player)));
	// Captions, read and of your own voice, are each person's choice on this device, for every
	// room it joins (Trevor, 2026-12-22: "enabled per user"). Its owner may agree to theirs on a
	// device that can't write any itself.
	$effect(() => {
		const call = held.call;
		if (call?.on && call.status === 'in') call.captions.captionMe(callSettings.current.captionMe);
	});
	followCaptions(
		() => held.call,
		() => held.spelling
	);
	// In the background nobody's camera comes (Trevor, 2026-12-18: saving the game's data), but
	// for the one the small call window shows.
	$effect(() => {
		const call = held.call;
		if (!call) return;
		const { showing, ready } = callFloat;
		call.unseen.floating(showing, ready);
		const follow = () => call.unseen.away(document.visibilityState === 'hidden');
		follow();
		document.addEventListener('visibilitychange', follow);
		return () => document.removeEventListener('visibilitychange', follow);
	});
	return held;
}

/** Shows `held` to this component's descendants, drawn apart from its screen (FloatedCall). */
export function showGameCall(held: GameCall): void {
	setContext(KEY, held);
}

/** The game screen's call, when this component is inside one that follows it. */
export function gameCallOf(): GameCall | undefined {
	return getContext<GameCall | undefined>(KEY);
}
