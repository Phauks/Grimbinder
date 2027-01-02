/**
 * The shared data Worker, `the-midnight-saloon-data` (wrangler.data.jsonc): accounts, script share
 * codes, reports with their admins, friends and groups (worker/friends/), and the admins' game
 * history (worker/game-ledger.ts) the Workshop (worker/workshop.ts), scheduled games (worker/schedule.ts), messages between
 * accounts (worker/messages/), questions about rulings (worker/rulings/) the forum (worker/forum/) and the codes admins hand out (worker/promo/), for production and every preview of the app (worker/shared-data.ts). Live rooms
 * stay in each build: a room only lasts one game and its protocol can differ between builds.
 *
 * It has no public address: the app Worker reaches it only through the `DATA` service
 * binding and keeps the routes, cookies, rate limits and sign-in email itself.
 *
 * Every night it copies its data to R2, for the admins to put back what goes missing
 * (worker/copies/).
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import {
	AccountDirectory,
	AccountEmail,
	AccountName,
	AccountUser,
	localAccounts,
	type AccountEnv
} from './account/objects.ts';
import { localReports, ReportBox, type ReportBoxEnv } from './report-box.ts';
import { localShare, SharedScript, type ShareEnv } from './share.ts';
import type { DataAnswer, DataCall, DataKind } from './shared-data.ts';
import * as copies from './copies/copies.ts';
import type { RestoreRequest } from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import {
	copyStatus,
	type CopyStatus
} from '../src/lib/core/protocol/admin/admin-status-protocol.ts';
import { FriendBook } from './friends/book.ts';
import { FriendGroup } from './friends/group.ts';
import { friendGroup } from './friends/groups.ts';
import { reportedPost } from '../src/lib/core/forum/forum.ts';
import { reportedPoll } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import { GameLedger } from './game-ledger.ts';
import { Forum } from './forum/forum.ts';
import { readTablePicture } from './table-pictures.ts';
import { Workshop } from './workshop.ts';
import { closeUpFor } from './workshop-close-up.ts';
import type { Reader } from './workshop-share.ts';
import { ScheduledGame, ScheduleList } from './schedule.ts';
import { AccountChatRoom } from './messages/chat.ts';
import * as joining from './messages/joining.ts';
import * as messages from './messages/messages.ts';
import { listChats, type Tell } from './messages/places.ts';
import * as reported from './messages/reported.ts';
import * as messagesPush from './messages/push.ts';
import * as voiceChannels from './messages/voice.ts';
import { PromoBook } from './promo/book.ts';
import { SurveyBook } from './surveys/book.ts';
import { RulingDesk } from './rulings/desk.ts';
import { RulingPool } from './rulings/pool.ts';
import { RulingQuestionBox } from './rulings/question.ts';
import * as rulings from './rulings/rulings.ts';
import { checkedState, judged, type PictureEnv } from './pictures/check.ts';
import type { MessageAction } from '../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	reportedRuling,
	type RulingAction
} from '../src/lib/core/protocol/rulings/rulings-protocol.ts';

export {
	AccountChatRoom,
	AccountDirectory,
	AccountEmail,
	AccountName,
	AccountUser,
	Forum,
	FriendBook,
	FriendGroup,
	GameLedger,
	PromoBook,
	SurveyBook,
	ReportBox,
	RulingDesk,
	RulingPool,
	RulingQuestionBox,
	ScheduledGame,
	ScheduleList,
	SharedScript,
	Workshop
};

export type DataEnv = Omit<AccountEnv, 'DATA'> &
	Pick<ShareEnv, 'SHARED_SCRIPTS'> &
	Pick<ReportBoxEnv, 'REPORTS'> &
	Pick<PictureEnv, 'PICTURES'> & {
		FRIEND_BOOKS: DurableObjectNamespace<FriendBook>;
		FRIEND_GROUPS: DurableObjectNamespace<FriendGroup>;
		GAME_LEDGER: DurableObjectNamespace<GameLedger>;
		WORKSHOPS: DurableObjectNamespace<Workshop>;
		SCHEDULED_GAMES: DurableObjectNamespace<ScheduledGame>;
		SCHEDULE_LISTS: DurableObjectNamespace<ScheduleList>;
		ACCOUNT_CHATS: DurableObjectNamespace<AccountChatRoom>;
		RULING_DESKS: DurableObjectNamespace<RulingDesk>;
		RULING_POOLS: DurableObjectNamespace<RulingPool>;
		RULING_QUESTIONS: DurableObjectNamespace<RulingQuestionBox>;
		FORUMS: DurableObjectNamespace<Forum>;
		PROMOS: DurableObjectNamespace<PromoBook>;
		SURVEYS: DurableObjectNamespace<SurveyBook>;
		WORKSHOP_FILES: R2Bucket;
		COPIES: R2Bucket;
	};

/** Each kind's class, and its object by key. */
const kinds: Record<DataKind, [{ prototype: object }, (env: DataEnv, key: string) => unknown]> = {
	user: [AccountUser, (env, key) => localAccounts(env).user(key)],
	address: [AccountEmail, (env, key) => localAccounts(env).address(key)],
	username: [AccountName, (env, key) => localAccounts(env).username(key)],
	directory: [
		AccountDirectory,
		(env, key) => env.ACCOUNT_DIRECTORY?.get(env.ACCOUNT_DIRECTORY.idFromName(key))
	],
	share: [SharedScript, localShare],
	reports: [ReportBox, localReports],
	friends: [FriendBook, (env, key) => env.FRIEND_BOOKS.get(env.FRIEND_BOOKS.idFromName(key))],
	groups: [FriendGroup, (env, key) => env.FRIEND_GROUPS.get(env.FRIEND_GROUPS.idFromName(key))],
	ledger: [GameLedger, (env, key) => env.GAME_LEDGER.get(env.GAME_LEDGER.idFromName(key))],
	workshop: [Workshop, (env, key) => env.WORKSHOPS.get(env.WORKSHOPS.idFromName(key))],
	schedule: [
		ScheduledGame,
		(env, key) => env.SCHEDULED_GAMES.get(env.SCHEDULED_GAMES.idFromName(key))
	],
	'schedule-list': [
		ScheduleList,
		(env, key) => env.SCHEDULE_LISTS.get(env.SCHEDULE_LISTS.idFromName(key))
	],
	forum: [Forum, (env, key) => env.FORUMS.get(env.FORUMS.idFromName(key))],
	promos: [PromoBook, (env, key) => env.PROMOS.get(env.PROMOS.idFromName(key))],
	surveys: [SurveyBook, (env, key) => env.SURVEYS.get(env.SURVEYS.idFromName(key))]
};

/** The methods the app may call on each kind of object: its own, not the runtime's. */
const callable = Object.fromEntries(
	Object.entries(kinds).map(([kind, [type]]) => [
		kind,
		new Set(
			Object.getOwnPropertyNames(type.prototype).filter(
				(name) => !['constructor', 'fetch', 'alarm'].includes(name)
			)
		)
	])
) as Record<DataKind, Set<string>>;

export default class DataService extends WorkerEntrypoint<DataEnv> {
	/** Runs one method on one shared object and returns its answer. */
	async call({ kind, key, method, args }: DataCall): Promise<unknown> {
		if (!callable[kind]?.has(method)) throw new Error(`No shared method ${kind}.${method}`);
		const stub = kinds[kind][1](this.env, key) as Record<
			string,
			(...args: unknown[]) => Promise<unknown>
		>;
		return stub[method](...args);
	}

	/** Several calls at once, each answered or refused on its own (shared-data.ts `send`). */
	async callAll(requests: DataCall[]): Promise<DataAnswer[]> {
		return Promise.all(
			requests.map(async (request): Promise<DataAnswer> => {
				try {
					return { ok: true, value: await this.call(request) };
				} catch (error) {
					return { ok: false, error };
				}
			})
		);
	}

	listCopies() {
		return copies.listCopies(this.env);
	}

	async copyStatus(): Promise<CopyStatus> {
		const { newest, full } = await copies.newestCopies(this.env);
		return copyStatus(newest, full, Date.now());
	}

	takeCopy() {
		return copies.takeCopy(this.env, 'asked', Date.now());
	}

	compareCopy(id: string) {
		return copies.compareCopy(this.env, id);
	}

	restoreCopy(id: string, asked: RestoreRequest) {
		return copies.restoreCopy(this.env, id, asked, Date.now());
	}

	listChats(account: string) {
		return listChats(this.env, account);
	}

	runMessages(account: string, action: MessageAction, body: Record<string, unknown>) {
		return messages.runMessages(this.env, account, action, body);
	}

	messagePushDevices(line: messagesPush.NewLine, open: string[]) {
		return messagesPush.pushDevices(this.env, line, open);
	}

	dropMessagePushDevices(gone: [account: string, endpoints: string[]][]) {
		return messagesPush.dropPushDevices(this.env, gone);
	}

	forgetMessages(account: string) {
		return messages.forgetMessages(this.env, account);
	}

	showMessages(account: string, on: boolean) {
		return messages.showMessages(this.env, account, on);
	}

	/**
	 * The words of a message, a group's poll, a question about a ruling or something in the forum,
	 * for a report of it.
	 */
	async messageSeenBy(account: string, chat: string, line: string) {
		const ruling = reportedRuling(chat);
		if (ruling) return rulings.rulingSeenBy(this.env, account, ruling, line);
		const post = reportedPost(chat, line);
		if (post) {
			const { FORUMS, FRIEND_BOOKS } = this.env;
			const blocked = await FRIEND_BOOKS.get(FRIEND_BOOKS.idFromName(account)).apart();
			return FORUMS.get(FORUMS.idFromName('all')).wordsSeenBy(post, {
				account,
				blocked,
				admin: false
			});
		}
		const poll = reportedPoll(chat, line);
		return poll
			? friendGroup(this.env, poll.code).pollWords(account, poll.poll)
			: reported.messageSeenBy(this.env, account, chat, line);
	}

	/** Who wrote a message or a ruling, or posted a group's poll. */
	async messageAuthor(chat: string, line: string) {
		const ruling = reportedRuling(chat);
		if (ruling) return rulings.rulingAuthor(this.env, ruling, line);
		const poll = reportedPoll(chat, line);
		return poll
			? friendGroup(this.env, poll.code).pollAuthor(poll.poll)
			: reported.messageAuthor(this.env, chat, line);
	}

	/** Nobody is told of a poll or a forum post that goes: its page reads them when it opens. */
	async takeDownMessage(chat: string, line: string): Promise<Tell[]> {
		const ruling = reportedRuling(chat);
		if (ruling) return [await rulings.takeDownRuling(this.env, ruling, line)];
		const post = reportedPost(chat, line);
		const poll = reportedPoll(chat, line);
		if (post) {
			const { FORUMS } = this.env;
			await FORUMS.get(FORUMS.idFromName('all')).remove(post.n, post.reply);
			if (!post.reply) await localReports(this.env).removePost(post.n);
		} else if (poll) await friendGroup(this.env, poll.code).takeDownPoll(poll.poll);
		else return reported.takeDownMessage(this.env, chat, line);
		return [];
	}

	leaveGroupChat(code: string, account: string) {
		return joining.leaveGroupChat(this.env, code, account);
	}

	voicePlace(channel: string) {
		return voiceChannels.voicePlace(this.env, channel);
	}

	voiceChannels(account: string, chat: string) {
		return voiceChannels.voiceChannels(this.env, account, chat);
	}

	voiceReaders(chat: string) {
		return voiceChannels.voiceReaders(this.env, chat);
	}

	endGroupChat(code: string) {
		return joining.endGroupChat(this.env, code);
	}

	exportMessages(account: string) {
		return messages.exportMessages(this.env, account);
	}

	listRulings(account: string) {
		return rulings.listRulings(this.env, account);
	}

	runRulings(
		account: string,
		action: RulingAction,
		body: Record<string, unknown>,
		room?: rulings.RulingRoom
	) {
		return rulings.runRulings(this.env, account, action, body, room);
	}

	closeToPublic(account: string) {
		return rulings.closeToPublic(this.env, account);
	}

	forgetRulings(account: string) {
		return rulings.forgetRulings(this.env, account);
	}

	exportRulings(account: string) {
		return rulings.exportRulings(this.env, account);
	}

	checkPicture(bytes: ArrayBuffer, hash?: string) {
		return checkedState(this.env, bytes, hash);
	}

	checkPictureFirst(bytes: ArrayBuffer, hash?: string) {
		return judged(this.env, bytes, hash);
	}

	tablePicture(folder: string, hash: string) {
		return readTablePicture(this.env.ACCOUNT_FILES, folder, hash);
	}

	closeUp(id: string, version?: number, reader?: Reader) {
		const { WORKSHOPS, WORKSHOP_FILES } = this.env;
		const store = WORKSHOPS.get(WORKSHOPS.idFromName('all'));
		return closeUpFor(store, WORKSHOP_FILES, id, version, reader);
	}

	/** Every night (`triggers` in wrangler.data.jsonc). */
	async scheduled(controller: ScheduledController): Promise<void> {
		await copies.nightlyCopy(this.env, controller.scheduledTime);
	}

	/** Nothing is served over HTTP. */
	override fetch(): Response {
		return new Response('Not found', { status: 404 });
	}
}
