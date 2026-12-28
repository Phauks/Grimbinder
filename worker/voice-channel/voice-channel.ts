import { DurableObject } from 'cloudflare:workers';
import type { RoomState } from '../../src/lib/core/sync/room.ts';
import { newVoiceState } from '../../src/lib/core/sync/room-voice.ts';
import {
	CHANNEL_CHECK_MS,
	CHANNEL_LIMITS,
	isChannelCallMessage,
	MAX_IN_CHANNEL,
	parseChannelMessage,
	quietStep,
	SPOKE_EVERY_MS,
	standingOf,
	type ChannelClosed,
	type ChannelNow,
	type ChannelPerson,
	type ChannelServerMessage
} from '../../src/lib/core/sync/voice-channel.ts';
import { isAdult, userStub } from '../account/objects.ts';
import { DeviceSockets } from '../device-sockets.ts';
import { friendBook } from '../friends/routes.ts';
import { lineOf } from '../messages/lines.ts';
import { accountSockets, requestAccount } from '../room-accounts.ts';
import type { RoomEnv } from '../room-env.ts';
import { closeSocket, sendText, type Attachment } from '../room-sockets.ts';
import * as voice from '../room-voice.ts';
import { loadModeration } from '../room-voice-moderation.ts';
import { restCameras } from '../room-voice-rest.ts';
import { voiceBudget } from '../voice-budget.ts';
import { camerasOn, facesFor, facesSeenBy, roomOfPeople, speakerId } from './people.ts';
import { gameNow, gameOf, gameSeenBy, type KeptGame } from './game.ts';
import { placeFor, tellOfCall, type CallPlacesEnv } from './place.ts';

export type VoiceChannelEnv = RoomEnv & CallPlacesEnv;

const KEY = 'channel';
/** Longer than any of the call's own messages (room-voice-protocol.ts MAX_ANSWER). */
const MAX_MESSAGE = 256 * 1024;
/** Comings and goings in this time are told to the group's open apps at once. */
const TELL_AFTER_MS = 1000;

interface Kept {
	/** The game started from here, while its room has people in it. */
	game?: KeptGame;
	/** The channel's id (channelId), or a Workshop item's call's (itemCallId). */
	channel: string;
	/** Makes speaker ids nobody can trace to an account; new each time the channel is empty. */
	salt: string;
	people: ChannelPerson[];
	/** When someone last talked. */
	spokeAt: number;
	/** Its cameras went off for the quiet since then. */
	rested?: true;
}

/**
 * One voice channel of a group, or the call of a Workshop item's people (place.ts), while someone
 * is in it (core/sync/voice-channel.ts), named by the channel's id. It runs a game room's own call for them, with nothing else of a room: what a
 * device may say is an allow-list, and there is no Storyteller, recording, stream, chat or code.
 * It keeps who is in it only while they are, and is deleted a minute after the last one leaves.
 */
export class VoiceChannel extends DurableObject<VoiceChannelEnv> {
	private readonly sockets = new DeviceSockets(this.ctx, this.env);
	/** The apps of whoever may see it are about to be told that who is here changed. */
	private telling = false;
	private readonly host: voice.VoiceHost = {
		ctx: this.ctx,
		env: {
			...this.env,
			// Not here: nothing said in a channel is recorded or streamed.
			RECORDINGS: undefined,
			ROOM_TRANSCRIBERS: undefined,
			STREAM_VIEW: undefined,
			VOICE_AUDIO_ONLY_GB: String(CHANNEL_LIMITS.audioOnlyGb),
			VOICE_STOP_GB: String(CHANNEL_LIMITS.stopGb)
		},
		load: async () => {
			const kept = await this.kept();
			return kept && this.room(kept);
		}
	};

	private kept(): Promise<Kept | undefined> {
		return this.ctx.storage.get<Kept>(KEY);
	}

	/** Changes what is kept at once: nothing else runs between reading it and writing it. */
	private async change(to: (kept: Kept) => Kept): Promise<Kept | undefined> {
		const kept = await this.kept();
		if (!kept) return undefined;
		const next = to(kept);
		if (next !== kept) await this.ctx.storage.put(KEY, next);
		return next;
	}

	private async room({ people }: Kept): Promise<RoomState> {
		return roomOfPeople(people, camerasOn(people, await voice.loadSfu(this.ctx)));
	}

	/** Someone who may is about to come to `channel`, as its route has checked. */
	async open(channel: string): Promise<void> {
		if (await this.kept()) return;
		const kept: Kept = { channel, salt: crypto.randomUUID(), people: [], spokeAt: Date.now() };
		await this.ctx.storage.put(KEY, kept);
		await voice.setVoice(this.host, await this.room(kept), {
			...newVoiceState(),
			noChat: true,
			screens: true
		});
		await this.ctx.storage.setAlarm(Date.now() + CHANNEL_CHECK_MS);
	}

	/** Who is here now, for `account`, who blocked or is blocked by `apart`, and their game. */
	async who(account: string, apart: string[]): Promise<ChannelNow> {
		const out = (await loadModeration(this.ctx))?.removed ?? [];
		const kept = await this.kept();
		const here = (kept?.people ?? []).filter((each) => !out.includes(each.id));
		return { people: facesSeenBy(here, account, apart), ...gameSeenBy(kept?.game, account, apart) };
	}

	/**
	 * `account` opened room `code` for a game with the people here, as its route has checked they
	 * may be here: everyone is asked whether they play, and nobody is moved. False unless they run
	 * that room, or once the owner took them out.
	 */
	async play(account: string, code: string): Promise<boolean> {
		const salt = (await this.kept())?.salt;
		const out = (await loadModeration(this.ctx))?.removed ?? [];
		if (!salt || out.includes(await speakerId(salt, account))) return false;
		const game = await gameOf(this.env, account, code);
		if (!game) return false;
		const kept = await this.change((now) => ({ ...now, game }));
		if (!kept) return false;
		await this.changed(kept);
		return true;
	}

	/** Its game goes once its room has nobody in it, or its starter may not be here any more. */
	private async checkGame(): Promise<void> {
		const { game, channel } = (await this.kept()) ?? {};
		if (!game || !channel) return;
		const place = await placeFor(this.env, channel, [game.account]);
		const now = place?.joined.includes(game.account) ? await gameNow(this.env, game) : undefined;
		const next = await this.change((kept) => {
			// Another game started meanwhile.
			if (kept.game?.code !== game.code) return kept;
			const next = { ...kept, game: now };
			if (!now) delete next.game;
			return next;
		});
		if (next && next.game?.here !== game.here) await this.changed(next);
	}

	override async fetch(request: Request): Promise<Response> {
		const account = requestAccount(request);
		if (!account) return new Response('Sign in first.', { status: 401 });
		const { client, server } = this.sockets.accept(request);
		const refused = await this.come(server, account);
		if (refused) this.letGo(server, refused);
		return new Response(null, { status: 101, webSocket: client });
	}

	private async come(ws: WebSocket, account: string): Promise<ChannelClosed | undefined> {
		const opened = await this.kept();
		if (!opened) return 'gone';
		const [place, profile, apart, { level }, id] = await Promise.all([
			placeFor(this.env, opened.channel, [account]),
			userStub(this.env, account).profile(),
			friendBook(this.env, account).apart(),
			voiceBudget(this.host.env),
			speakerId(opened.salt, account)
		]);
		if (!profile?.username || !place?.joined.includes(account)) return 'gone';
		if (profile.suspended) return 'suspended';
		if (level === 'stop') return 'budget';
		const person: ChannelPerson = {
			id,
			account,
			name: profile.username,
			icon: profile.icon ?? null,
			apart,
			adult: profile.adult === true,
			owner: place.owner === account,
			hides: []
		};
		let full = false;
		const kept = await this.change((now) => {
			const others = now.people.filter((each) => each.account !== account);
			full = others.length >= MAX_IN_CHANNEL;
			if (full) return now;
			const spokeAt = others.length ? now.spokeAt : Date.now();
			return { ...now, people: [...others, person], spokeAt };
		});
		if (!kept) return 'gone';
		if (full) return 'full';
		// One device each: the one they were on lets go.
		for (const other of accountSockets(this.ctx, account))
			if (other !== ws) this.letGo(other, 'moved');
		ws.serializeAttachment({ role: 'player', memberId: id } satisfies Attachment);
		await lineOf(this.env, account).joinedVoice(this.ctx.id.toString());
		await this.changed(kept);
		return undefined;
	}

	override webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		return this.sockets.take(ws, () => this.receive(ws, raw));
	}

	private async receive(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return;
		const who = ws.deserializeAttachment() as Attachment | null;
		const kept = await this.kept();
		if (who?.role !== 'player' || !kept) return;
		const me = kept.people.find((each) => each.id === who.memberId);
		if (!me) return;
		let said: unknown;
		try {
			said = JSON.parse(raw);
		} catch {
			return;
		}
		const own = parseChannelMessage(said);
		if (own?.type === 'channel-spoke') return this.active();
		if (own?.type === 'channel-adult') {
			if (me.adult || !(await isAdult(this.env, me.account))) return;
			return this.changePerson(me.id, (now) => ({ ...now, adult: true }));
		}
		if (own?.type === 'channel-hide') {
			if (me.hides.includes(own.member) || !kept.people.some((each) => each.id === own.member))
				return;
			return this.changePerson(me.id, (now) => ({ ...now, hides: [...now.hides, own.member] }));
		}
		if (!isChannelCallMessage(said)) return;
		const { type, on } = said as { type: string; on?: unknown };
		const switched = type === 'voice-camera' || type === 'voice-mic' || type === 'voice-screen';
		if (switched && on === true) {
			if (type === 'voice-camera') {
				const cameras = camerasOn(kept.people, await voice.loadSfu(this.ctx));
				// Under 18, or one camera too many: it stays off for everyone.
				if (standingOf(me, kept.people, cameras).voiceOnly) return this.tellPeople(kept);
			}
			await this.active();
		}
		await voice.voiceMessage(this.host, ws, who, said, await this.room(kept));
		// Who may turn a camera on follows how many are on, and who is shown whom the owner took out.
		if (['voice-join', 'voice-camera', 'voice-leave', 'voice-moderate'].includes(type)) {
			const now = await this.kept();
			if (now) await this.follow(now);
		}
	}

	private async changePerson(id: string, to: (person: ChannelPerson) => ChannelPerson) {
		const next = await this.change((kept) => ({
			...kept,
			people: kept.people.map((each) => (each.id === id ? to(each) : each))
		}));
		if (next) await this.follow(next);
	}

	/** Someone talked, or turned something on. */
	private async active(): Promise<void> {
		await this.change((kept) => {
			if (!kept.rested && Date.now() - kept.spokeAt < SPOKE_EVERY_MS / 2) return kept;
			const next = { ...kept, spokeAt: Date.now() };
			delete next.rested;
			return next;
		});
	}

	/** The call and everyone's screen follow who is here and what they may do. */
	private async follow(kept: Kept): Promise<void> {
		voice.followVoiceRoster(this.host, await this.room(kept));
		await this.tellPeople(kept);
	}

	/** Someone came or went. */
	private async changed(kept: Kept): Promise<void> {
		await this.follow(kept);
		if (this.telling) return;
		this.telling = true;
		this.ctx.waitUntil(this.tellOthers(kept.channel));
	}

	private async tellOthers(channel: string): Promise<void> {
		await scheduler.wait(TELL_AFTER_MS);
		this.telling = false;
		try {
			await tellOfCall(this.env, channel);
		} catch (error) {
			// They see it when they next open the group or the item.
			console.error('Voice channel: nobody was told', String(error));
		}
	}

	private async tellPeople({ people, game }: Kept): Promise<void> {
		const cameras = camerasOn(people, await voice.loadSfu(this.ctx));
		const out = (await loadModeration(this.ctx))?.removed ?? [];
		for (const ws of this.ctx.getWebSockets()) {
			const who = ws.deserializeAttachment() as Attachment | null;
			const me = who?.role === 'player' && people.find((each) => each.id === who.memberId);
			if (!me) continue;
			const { voiceOnly } = standingOf(me, people, cameras);
			this.tell(ws, {
				type: 'channel-state',
				// Whom the owner took out only the owner sees, to let them back in.
				people: facesFor(
					people.filter((each) => me.owner || each === me || !out.includes(each.id)),
					me
				),
				...(me.owner && { owner: true as const }),
				...(me.adult && { adult: true as const }),
				...(me.adult && voiceOnly && { full: true as const }),
				...gameSeenBy(game, me.account, me.apart)
			});
		}
	}

	private tell(ws: WebSocket, message: ChannelServerMessage): void {
		sendText(ws, JSON.stringify(message));
	}

	private letGo(ws: WebSocket, reason: ChannelClosed): void {
		this.tell(ws, { type: 'channel-closed', reason });
		closeSocket(ws, 4403, reason);
	}

	override async webSocketClose(ws: WebSocket): Promise<void> {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role !== 'player') return;
		const kept = await this.kept();
		const me = kept?.people.find((each) => each.id === who.memberId);
		if (!kept || !me) return;
		await voice.voiceSocketGone(this.host, ws, await this.room(kept));
		// Gone to another device, or back already.
		if (this.isOpen(me.account, ws)) return;
		await this.remove([me.account]);
	}

	private isOpen(account: string, going?: WebSocket): boolean {
		return accountSockets(this.ctx, account).some(
			(ws) => ws !== going && ws.readyState === WebSocket.OPEN && ws.deserializeAttachment()
		);
	}

	/** These accounts are out of the call: nothing more is said of them here. */
	private async remove(accounts: readonly string[], reason?: ChannelClosed): Promise<void> {
		if (!accounts.length) return;
		for (const account of accounts) {
			if (reason) for (const ws of accountSockets(this.ctx, account)) this.letGo(ws, reason);
			await lineOf(this.env, account).leftVoice(this.ctx.id.toString());
		}
		const before = await this.kept();
		const next = await this.change((kept) => ({
			...kept,
			people: kept.people.filter((each) => !accounts.includes(each.account))
		}));
		if (!next || next.people.length === before?.people.length) return;
		await this.changed(next);
		if (!next.people.length) await this.ctx.storage.setAlarm(Date.now() + CHANNEL_CHECK_MS);
	}

	/**
	 * Looks again at who may be here and who may meet: someone here blocked someone, left the
	 * group or the item, was suspended, or the channel changed. Also run every minute, for anything missed.
	 */
	async look(): Promise<void> {
		const kept = await this.kept();
		if (!kept?.people.length) return;
		const place = await placeFor(
			this.env,
			kept.channel,
			kept.people.map((each) => each.account)
		);
		const looks = await Promise.all(
			kept.people.map(async ({ account }) => {
				const [apart, profile] = await Promise.all([
					friendBook(this.env, account).apart(),
					userStub(this.env, account).profile()
				]);
				const adult = profile?.adult === true;
				return { account, apart, adult, open: !!profile, suspended: !!profile?.suspended };
			})
		);
		const next = await this.change((now) => ({
			...now,
			people: now.people.map((each) => {
				const { apart, adult } = looks.find((look) => look.account === each.account) ?? each;
				return { ...each, apart, adult, owner: place?.owner === each.account };
			})
		}));
		if (!next) return;
		const accounts = (goes: (look: (typeof looks)[number]) => boolean) =>
			looks.filter(goes).map((look) => look.account);
		const mayStay = ({ account, open }: (typeof looks)[number]) =>
			open && !!place?.joined.includes(account);
		await this.follow(next);
		await this.remove(
			accounts((look) => !mayStay(look)),
			'gone'
		);
		await this.remove(
			accounts((look) => mayStay(look) && look.suspended),
			'suspended'
		);
		// Their device vanished without a word.
		await this.remove(accounts((look) => !this.isOpen(look.account)));
	}

	override async alarm(): Promise<void> {
		const kept = await this.kept();
		if (!kept?.people.length && !kept?.game) return this.forget();
		await this.ctx.storage.setAlarm(Date.now() + CHANNEL_CHECK_MS);
		await this.checkGame().catch((error: unknown) =>
			console.error('Voice channel: its game was not checked', String(error))
		);
		// Everyone is playing, or went: there is no call to look after.
		if (!kept.people.length) return;
		const step = quietStep(Date.now() - kept.spokeAt);
		if (step === 'end') {
			return this.remove(
				kept.people.map((each) => each.account),
				'quiet'
			);
		}
		if (step === 'cameras' && !kept.rested) {
			await this.change((now) => ({ ...now, rested: true }));
			await restCameras(this.host, await this.room(kept));
			for (const ws of this.ctx.getWebSockets()) this.tell(ws, { type: 'channel-quiet' });
			await this.follow(kept);
		}
		await this.look().catch((error: unknown) =>
			// Asked again in a minute.
			console.error('Voice channel: not checked', String(error))
		);
	}

	private async forget(): Promise<void> {
		for (const ws of this.ctx.getWebSockets()) this.letGo(ws, 'gone');
		await this.ctx.storage.deleteAll();
	}
}
