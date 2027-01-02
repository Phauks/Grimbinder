/**
 * Data that production and every preview share (Trevor, 2026-10-19: "I would prefer it all
 * uses the same. Don't mind mixing prod with beta"). Previews get their own empty Durable
 * Objects, so the shared ones live in a second Worker, `the-midnight-saloon-data`
 * (worker/data-service.ts), reached through the `DATA` service binding. A preview's binding
 * always reaches that Worker's production deployment
 * (developers.cloudflare.com/workers/previews/resources/).
 *
 * Without the binding, this Worker's own objects are used, as before.
 */
import type {
	CopyContents,
	RestoreRequest,
	RestoreResult,
	ServerCopy
} from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import type { CopyStatus } from '../src/lib/core/protocol/admin/admin-status-protocol.ts';
import type {
	MessageAction,
	MessagesResponse
} from '../src/lib/core/protocol/messages/messages-protocol.ts';
import type { TablePicture } from './table-pictures.ts';
import type { PictureState } from '../src/lib/core/protocol/pictures/picture-check.ts';
import type { MessagesAnswer, Tell } from './messages/places.ts';
import type { VoicePlace } from './messages/voice.ts';
import type { AccountDevices, NewLine } from './messages/push.ts';
import type {
	RulingAction,
	RulingsResponse
} from '../src/lib/core/protocol/rulings/rulings-protocol.ts';
import type { RulingRoom, RulingsAnswer } from './rulings/rulings.ts';
import type { WorkshopCloseUp } from '../src/lib/core/workshop/close-up-kinds.ts';
import type { Reader } from './workshop-share.ts';

/** The kinds of shared object, by what each is found by. */
export type DataKind =
	| 'user'
	| 'address'
	| 'username'
	| 'directory'
	| 'share'
	| 'reports'
	| 'friends'
	| 'groups'
	| 'ledger'
	| 'workshop'
	| 'schedule'
	| 'schedule-list'
	| 'forum'
	| 'promos'
	| 'surveys';

/** One method call on one shared object. */
export interface DataCall {
	kind: DataKind;
	key: string;
	method: string;
	args: unknown[];
}

/** What became of one call among several sent together. */
export type DataAnswer = { ok: true; value: unknown } | { ok: false; error: unknown };

/** What the shared data Worker offers over its service binding. */
export interface DataBinding {
	call(request: DataCall): Promise<unknown>;
	/** Several calls at once, each answered on its own; missing from an older data Worker. */
	callAll(requests: DataCall[]): Promise<DataAnswer[]>;
	/** The nightly copies (worker/copies/copies.ts), for the admins' routes. */
	listCopies(): Promise<ServerCopy[]>;
	takeCopy(): Promise<ServerCopy>;
	/** Whether the last copy worked; missing from an older data Worker. */
	copyStatus(): Promise<CopyStatus>;
	compareCopy(id: string): Promise<CopyContents | undefined>;
	restoreCopy(id: string, asked: RestoreRequest): Promise<RestoreResult | undefined>;
	/** Messages between accounts (worker/messages/messages.ts), for an account signed in. */
	listChats(account: string): Promise<MessagesResponse>;
	runMessages(
		account: string,
		action: MessageAction,
		body: Record<string, unknown>
	): Promise<MessagesAnswer>;
	/** The devices a new message is pushed to, once `open`, the accounts with an app open, were told. */
	messagePushDevices(line: NewLine, open: string[]): Promise<AccountDevices[]>;
	dropMessagePushDevices(gone: [account: string, endpoints: string[]][]): Promise<void>;
	forgetMessages(account: string): Promise<void>;
	/** Takes what a closed account wrote out of its chats, or brings it back. */
	showMessages(account: string, on: boolean): Promise<void>;
	/** The words of a message `account` can read, for a report of it. */
	messageSeenBy(account: string, chat: string, line: string): Promise<string | undefined>;
	/** Who wrote it; missing from an older data Worker. */
	messageAuthor(chat: string, line: string): Promise<string | undefined>;
	/** Deletes a reported message; who to tell. */
	takeDownMessage(chat: string, line: string): Promise<Tell[]>;
	/** A group's voice channels (worker/messages/voice.ts); missing from an older data Worker. */
	voicePlace(channel: string): Promise<VoicePlace | undefined>;
	voiceChannels(account: string, chat: string): Promise<string[]>;
	voiceReaders(chat: string): Promise<string[]>;
	leaveGroupChat(code: string, account: string): Promise<void>;
	endGroupChat(code: string): Promise<void>;
	exportMessages(account: string): Promise<object[]>;
	/** Questions about rulings (worker/rulings/rulings.ts), for an account signed in. */
	listRulings(account: string): Promise<RulingsResponse>;
	runRulings(
		account: string,
		action: RulingAction,
		body: Record<string, unknown>,
		room?: RulingRoom
	): Promise<RulingsAnswer>;
	/** They took back that they are 18 or over, so no more of the general public's questions. */
	closeToPublic(account: string): Promise<void>;
	/** Whether others may see a picture (worker/pictures/); missing from an older data Worker. */
	checkPicture(bytes: ArrayBuffer, hash?: string): Promise<PictureState>;
	/** Null when the checker couldn't be asked, for a page that waits for its answer. */
	checkPictureFirst(bytes: ArrayBuffer, hash?: string): Promise<PictureState | null>;
	/** An exported table's picture, for whoever has its link (worker/table-pictures.ts). */
	tablePicture(folder: string, hash: string): Promise<TablePicture | undefined>;
	/** What a Workshop item's picture shows of it in use; missing from an older data Worker. */
	closeUp(id: string, version?: number, reader?: Reader): Promise<WorkshopCloseUp | undefined>;
	forgetRulings(account: string): Promise<void>;
	exportRulings(account: string): Promise<object>;
}

interface Waiting {
	request: DataCall;
	answer(value: unknown): void;
	refuse(error: unknown): void;
}

/** The calls made in this turn, for each binding, until they are sent. */
const waiting = new WeakMap<DataBinding, Waiting[]>();
/** Turns waited, so calls that follow from the same answer, some a step later, go together. */
const TURNS = 10;

/**
 * Calls made together travel together. One request may call another Worker at most 32 times,
 * and every call past that throws
 * (developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/#limits), which an
 * account with a handful of friends would reach at a few calls for each. Waits only for turns
 * of the same request, never a timer, so no other request's calls are mixed in.
 */
function send(binding: DataBinding, request: DataCall): Promise<unknown> {
	return new Promise((answer, refuse) => {
		const one: Waiting = { request, answer, refuse };
		const others = waiting.get(binding);
		if (others) return void others.push(one);
		waiting.set(binding, [one]);
		void (async () => {
			for (let i = 0; i < TURNS; i++) await undefined;
			const calls = waiting.get(binding) ?? [];
			waiting.delete(binding);
			await deliver(binding, calls);
		})();
	});
}

async function deliver(binding: DataBinding, calls: Waiting[]): Promise<void> {
	if (calls.length > 1) {
		try {
			const answers = await binding.callAll(calls.map(({ request }) => request));
			calls.forEach((one, i) => {
				const got = answers[i];
				if (got.ok) one.answer(got.value);
				else one.refuse(got.error);
			});
			return;
		} catch (e) {
			// A data Worker from before this one takes them one at a time, as it always did.
			if (!String(e).includes('does not implement')) return calls.forEach((one) => one.refuse(e));
		}
	}
	for (const one of calls) binding.call(one.request).then(one.answer, one.refuse);
}

/**
 * Stands in for a stub of the shared data Worker's object. A Durable Object stub can't be
 * handed across a service binding, so each method call goes over it by name, with plain data
 * in and out, as calls to a stub do. Calls made together are sent as one (`send`).
 */
export function remote<T>(binding: DataBinding, kind: DataKind, key: string): T {
	return new Proxy(
		{},
		{
			get: (_target, method) =>
				typeof method === 'string' && method !== 'then'
					? (...args: unknown[]) => send(binding, { kind, key, method, args })
					: undefined
		}
	) as T;
}
