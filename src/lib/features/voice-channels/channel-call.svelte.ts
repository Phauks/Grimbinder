/**
 * This device's call in a group's voice channel, or of a Workshop item's people (Trevor, 2026-12-27: "run at the same time that
 * you are in an editor"): one for the whole app, so it goes on while its person moves from page
 * to page. ChannelCallHere, which the app's frame mounts, joins and plays it; the group's page
 * (ChannelPane) and the bar at the menu's or page's foot (ChannelBar) show it. Everyone joins
 * with their microphone and camera off.
 */
import {
	chatAndChannel,
	groupOfChat,
	itemOfCall,
	VOICE_JOIN_API,
	voiceSocketApi,
	type VoiceJoined
} from '#lib/core/protocol/messages/messages-protocol.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import type {
	ChannelClientMessage,
	ChannelClosed,
	ChannelFace,
	ChannelGame,
	ChannelServerMessage
} from '#lib/core/sync/voice-channel.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
import { RoomSocket } from '#lib/features/room/room-socket.svelte.ts';
import type { GameCall, InChannel } from '#lib/features/voice/game-call.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { offerToast, toast } from '#lib/ui/primitives/toaster.ts';
import { channelNow } from './channel-now.svelte.ts';

/** The channel a call is in, as it was called when its person joined. */
export interface ChannelPlace {
	/** The channel's id, or a Workshop item's call's (itemCallId). */
	channel: string;
	/** The channel's name, or the item's. */
	name: string;
	/** The group's name, or that it is a Workshop item. */
	group: string;
}

class ChannelCall implements InChannel {
	/** Where this device is, or is joining. */
	place = $state.raw<ChannelPlace>();
	/** The connection to it; none until the server let this device in. */
	socket = $state.raw<RoomSocket>();
	/** The call itself, while ChannelCallHere holds it. */
	held = $state.raw<GameCall>();
	/** Everyone there this person may meet, themselves included, by speaker id. */
	people = $state.raw<Readonly<Record<string, ChannelFace>>>({});
	/** This person runs the call: they own the group, or are the item's author. */
	owner = $state(false);
	/** This person has yet to say that they may use a camera here. */
	asksAge = $state(false);
	/** As many cameras are on as may be. */
	camerasFull = $state(false);
	/** The game someone started from here, while its room has people in it. */
	game = $state.raw<ChannelGame>();
	/** The game this person is being asked to play. */
	asked = $state.raw<ChannelGame>();
	/** The channel they left for a game, until they are offered the way back. */
	leftFor = $state.raw<ChannelPlace>();
	/** They pressed their camera's button and said they are old enough: it comes on when it may. */
	cameraWanted = $state(false);

	/** Whose camera and screen this person reported, by username: ids change with a new call. */
	#hidden: readonly string[] = [];
	/** The ids this connection was told of. */
	#toldHidden: readonly string[] = [];
	/** The server let go of a channel nobody was in for a moment, so it is joined once more. */
	#triedAgain = false;
	/** The game's room they were asked about here, or that was on when they came; null before word. */
	#knownGame: string | undefined | null = null;
	#account: string | undefined;
	#unfollow: (() => void) | undefined;

	/** The code of the group whose channel this device is in. */
	get group(): string | undefined {
		return this.place && groupOfChat(chatAndChannel(this.place.channel).chat);
	}

	/** Who runs the call, for what they do to someone. */
	get runBy(): string {
		const item = this.place && itemOfCall(this.place.channel);
		return t(item ? 'beside-call.author' : 'voice-channels.owner');
	}

	in(channel: string | undefined): boolean {
		return channel !== undefined && this.place?.channel === channel;
	}

	async join(place: ChannelPlace): Promise<void> {
		if (this.in(place.channel)) return;
		this.leave();
		this.leftFor = undefined;
		this.place = place;
		this.#account = account.user?.id;
		this.#unfollow = account.onChange((user) => user?.id !== this.#account && this.leave());
		await this.#open(place);
	}

	leave(): void {
		this.#unfollow?.();
		this.#unfollow = undefined;
		this.#hidden = [];
		this.#triedAgain = false;
		this.#knownGame = null;
		this.asked = undefined;
		this.#close();
		this.place = undefined;
	}

	/** A game takes the whole screen, with a call of its own. */
	leaveForGame(): void {
		const { place } = this;
		if (!place) return;
		this.leave();
		this.leftFor = place;
		toast(t('voice-channels.leftForGame', { name: place.name }));
	}

	/** Out of the game: the channel they left for it, one press away. */
	offerBack(): void {
		const place = this.leftFor;
		this.leftFor = undefined;
		if (!place || this.place) return;
		offerToast(
			t('voice-channels.backTo', { name: place.name }),
			t('voice-channels.join'),
			() => void this.join(place)
		);
	}

	/** Someone started a game from here: asked once, and never whoever started it. */
	#hearGame(game: ChannelGame | undefined): void {
		this.game = game;
		const known = this.#knownGame;
		this.#knownGame = game?.code;
		if (this.asked && this.asked.code !== game?.code) this.asked = undefined;
		if (!game || known === null || known === game.code) return;
		if (game.by !== account.user?.username) this.asked = game;
	}

	#close(): void {
		this.socket?.stop();
		this.socket = undefined;
		this.#toldHidden = [];
		this.people = {};
		this.game = undefined;
		this.owner = this.asksAge = this.camerasFull = this.cameraWanted = false;
	}

	async #open(place: ChannelPlace): Promise<void> {
		try {
			const { at } = await call<VoiceJoined>(VOICE_JOIN_API, 'POST', { chat: place.channel });
			// They left, or joined another, meanwhile.
			if (this.place !== place) return;
			this.socket = new RoomSocket(
				'',
				undefined,
				(message) => this.#hear(place, message as unknown as ChannelServerMessage),
				() => (this.#toldHidden = []),
				voiceSocketApi(at)
			);
		} catch (error) {
			if (this.place !== place) return;
			this.leave();
			const gone = error instanceof AccountApiError && error.status === 404;
			if (gone) return this.#say('gone', place);
			toast(t('voice-channels.joinFailed'), error instanceof Error ? error.message : undefined);
		}
	}

	#send(message: ChannelClientMessage): void {
		this.socket?.send(message as unknown as ClientMessage);
	}

	#hear(place: ChannelPlace, message: ChannelServerMessage): void {
		if (this.place !== place) return;
		if (message.type === 'channel-state') {
			this.#triedAgain = false;
			this.people = message.people;
			this.owner = message.owner === true;
			this.asksAge = !message.adult;
			this.camerasFull = message.full === true;
			this.#hearGame(message.game);
			this.#tellHidden();
		} else if (message.type === 'channel-quiet') {
			this.held?.call?.mute('video', true);
			toast(t('voice-channels.quietCameras'));
		} else if (message.type === 'channel-closed') {
			if (message.reason === 'gone' && !this.#triedAgain) {
				this.#triedAgain = true;
				this.#close();
				void this.#open(place);
				return;
			}
			this.leave();
			this.#say(message.reason, place);
		}
	}

	#say(reason: ChannelClosed, { name }: ChannelPlace): void {
		toast(t(`voice-channels.closed.${reason}`, { name }));
	}

	/** This person talked just now, so the call goes on. */
	spoke(): void {
		this.#send({ type: 'channel-spoke' });
	}

	/** Asks, once, whether they are old enough for a camera or a shared screen here. */
	async mayBeSeen(): Promise<boolean> {
		if (!this.asksAge) return true;
		const { socket } = this;
		if (!(await ensureAdult('channel-camera')) || this.socket !== socket) return false;
		this.#send({ type: 'channel-adult' });
		return true;
	}

	/** Their camera's button, pressed before they said so. */
	async askCamera(): Promise<void> {
		this.cameraWanted = await this.mayBeSeen();
	}

	/** Opens the app's Report form about `speaker`, whose camera and screen stop coming here. */
	report(speaker: string): void {
		const { place } = this;
		const face = this.people[speaker];
		if (!place || !face) return;
		this.#hidden = [...this.#hidden, face.username];
		this.#tellHidden();
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.profile', { name: face.username }),
			details: itemOfCall(place.channel)
				? t('beside-call.reportedIn', { name: place.name })
				: t('voice-channels.reportedIn', { name: place.name, group: place.group }),
			about: { kind: 'account', id: face.username }
		});
	}

	#tellHidden(): void {
		for (const [member, { username }] of Object.entries(this.people)) {
			if (!this.#hidden.includes(username) || this.#toldHidden.includes(member)) continue;
			this.#toldHidden = [...this.#toldHidden, member];
			this.#send({ type: 'channel-hide', member });
		}
	}
}

export const channelCall = new ChannelCall();
channelNow.call = channelCall;
