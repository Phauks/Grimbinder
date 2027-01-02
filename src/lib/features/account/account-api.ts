/**
 * Calls to the accounts API (`worker/account/routes.ts`). Every change is a JSON request,
 * which the Worker requires together with our own `Origin`.
 */
import { NOTICE_SEEN_API } from '#lib/core/protocol/account/notices.ts';
import type { RatingProgress } from '#lib/core/feedback/index.ts';
import { HELPER_API } from '#lib/core/helper/helper.ts';
import { HELPER_TRANSLATE_API } from '#lib/core/helper/translate.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { fetchJson, fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
import { FILES_PATH } from '#lib/core/protocol/account/account-files.ts';
import { ACCEPT_POLICY_API, ACCOUNT_HEADER } from '#lib/core/protocol/account/account-protocol.ts';
import type {
	AcceptPolicyRequest,
	ApiError,
	DeviceSession,
	DocKind,
	LookupResponse,
	ProfileDoc,
	PutDocRequest,
	ConfirmRequest,
	SecondStepKey,
	SecondStepSetUp,
	SessionInfo,
	SetAdultRequest,
	StartResponse,
	SyncRequest,
	SyncResponse,
	UserResponse,
	WordRefusal
} from '#lib/core/protocol/account/account-protocol.ts';
import { STORYTELLER_RATING_API } from '#lib/core/protocol/account/account-protocol.ts';
import type {
	AccountKey,
	KeyRequest,
	CreateKeyResponse,
	KeysResponse
} from '#lib/core/protocol/account/account-keys.ts';
import {
	WEBHOOKS_API,
	type CreateWebhookResponse,
	type Webhook,
	type WebhookRequest,
	type WebhooksResponse
} from '#lib/core/protocol/account/webhooks.ts';

const KEYS_PATH = '/api/account/keys';

/** Everything stored for the account, as JSON. */
const EXPORT_PATH = '/api/account/export';
/** An account's pictures and sounds can be 300 MB, or 5 GB with Pro. */
const EXPORT_TIMEOUT_MS = 10 * 60_000;
/** The Helper may take a minute over a whole game (worker/helper/adapters/). */
const HELPER_TIMEOUT_MS = 65_000;
const SYNC_PATH = '/api/account/sync';
/** A sound pack is 8 MB, which a slow connection sends in about this long. */
const FILE_TIMEOUT_MS = 4 * 60_000;
const TIMEOUTS: Record<string, number> = {
	// Up to 4 MB each way: one that ran out of time would be tried again forever.
	[SYNC_PATH]: SLOW_FETCH_TIMEOUT_MS,
	[EXPORT_PATH]: EXPORT_TIMEOUT_MS,
	[HELPER_API]: HELPER_TIMEOUT_MS,
	[HELPER_TRANSLATE_API]: HELPER_TIMEOUT_MS
};

/** A failed call, with a message to show. `status` is 0 when the server couldn't be reached. */
export class AccountApiError extends Error {
	constructor(
		message: string,
		readonly status: number,
		/** For a 409 on a document: the server's copy. */
		readonly body?: unknown
	) {
		super(message);
		this.name = 'AccountApiError';
	}
}

/**
 * The account this page is in, sent with its requests: the browser may be in another by now,
 * switched to in a different tab, and the server then answers as if signed out.
 */
let caller: { id?: string; refused?: () => void } = {};

/** `refused` runs when the server answers that this page isn't signed in to that account. */
export function callAs(id: string | undefined, refused: () => void): void {
	caller = { id, refused };
}

/** `url`, a socket's, naming the account this page is in, as sockets can't send a header. */
export function asCaller(url: string): string {
	return caller.id ? `${url}${url.includes('?') ? '&' : '?'}as=${caller.id}` : url;
}

const callerHeader = (path: string): Record<string, string> =>
	caller.id && !path.startsWith('/api/auth/') ? { [ACCOUNT_HEADER]: caller.id } : {};

/** One call to the Worker's signed-in API; friends (`features/friends/`) uses it too. */
export async function call<T>(
	path: string,
	method = 'GET',
	body?: unknown,
	headers: Record<string, string> = {},
	/** For a call that sends or reads much more than most. */
	timeoutMs = TIMEOUTS[path]
): Promise<T> {
	if (inSampleFrame()) {
		const { answerSample, PASS } = await import('#lib/features/showcase/samples/answers.ts');
		const answer = answerSample(path, method, body);
		if (answer !== PASS) return answer as T;
	}
	let response: Response;
	let data: unknown;
	try {
		({ response, body: data } = await fetchJson(path, {
			method,
			timeoutMs,
			credentials: 'same-origin',
			headers: {
				...callerHeader(path),
				...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
				...headers
			},
			body: method === 'GET' ? undefined : JSON.stringify(body ?? {})
		}));
	} catch {
		throw new AccountApiError(
			navigator.onLine === false ? t('account.api.offline') : t('account.api.unreachable'),
			0
		);
	}
	if (!response.ok) {
		const stopped = (data as Partial<WordRefusal> | undefined)?.stopped;
		if (response.status === 422 && stopped) stoppedWords.show(stopped);
		if (response.status === 401 && callerHeader(path)[ACCOUNT_HEADER]) caller.refused?.();
		const message =
			typeof data === 'object' && data !== null && typeof (data as ApiError).error === 'string'
				? (data as ApiError).error
				: t('account.api.httpStatus', { status: response.status });
		throw new AccountApiError(message, response.status, data);
	}
	return data as T;
}

/** Sends one part of a larger file, as bytes, and reads the answer. */
export async function sendBytes<T>(path: string, bytes: Blob, timeoutMs: number): Promise<T> {
	const { response, body } = await fetchJson(path, {
		method: 'PUT',
		timeoutMs,
		credentials: 'same-origin',
		headers: { ...callerHeader(path), 'Content-Type': 'application/octet-stream' },
		body: bytes
	}).catch(() => {
		throw new AccountApiError(t('account.api.unreachable'), 0);
	});
	if (!response.ok) throw fileError(response);
	return body as T;
}

/** Asks for a file in words, and reads it as it is. */
export async function callForFile(path: string, body: unknown, timeoutMs: number): Promise<Blob> {
	const response = await fetchWithTimeout(path, {
		method: 'POST',
		timeoutMs,
		credentials: 'same-origin',
		headers: { ...callerHeader(path), 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	}).catch(() => {
		throw new AccountApiError(t('account.api.unreachable'), 0);
	});
	if (!response.ok) throw fileError(response);
	return response.blob();
}

async function reachFile(hash: string, init: RequestInit = {}): Promise<Response> {
	try {
		return await fetchWithTimeout(`${FILES_PATH}${hash}`, {
			timeoutMs: FILE_TIMEOUT_MS,
			credentials: 'same-origin',
			...init,
			headers: { ...callerHeader(FILES_PATH), ...init.headers }
		});
	} catch {
		throw new AccountApiError(t('account.api.unreachable'), 0);
	}
}

const fileError = ({ status }: Response) =>
	new AccountApiError(t('account.api.httpStatus', { status }), status);

export const accountApi = {
	session: () => call<SessionInfo>('/api/auth/session'),
	lookup: (email: string) => call<LookupResponse>('/api/auth/lookup', 'POST', { email }),
	/** `creating` is for the account this code makes; its password is only checked here. */
	start: (email: string, creating?: { username: string; password: string }) =>
		call<StartResponse>('/api/auth/start', 'POST', { email, ...creating }),
	/** `password` is for the account this code makes. */
	verifyCode: (
		email: string,
		code: string,
		remember: boolean,
		password?: string,
		acceptPrivacy?: string
	) =>
		call<SessionInfo>('/api/auth/verify', 'POST', {
			email,
			code,
			remember,
			password,
			acceptPrivacy
		}),
	signInWithPassword: (
		email: string,
		password: string,
		remember: boolean,
		acceptPrivacy?: string
	) =>
		call<SessionInfo>('/api/auth/password', 'POST', { email, password, remember, acceptPrivacy }),
	verifyLink: (email: string, token: string, acceptPrivacy?: string) =>
		call<SessionInfo>('/api/auth/verify', 'POST', { email, token, acceptPrivacy }),
	sessions: () =>
		call<{ sessions: DeviceSession[] }>('/api/account/sessions').then((r) => r.sessions),
	endSession: (id: string) =>
		call<{ ok: true }>(`/api/account/sessions/${encodeURIComponent(id)}`, 'DELETE'),
	endOtherSessions: () => call<{ ok: true }>('/api/account/sessions/others', 'POST'),
	/** Whether a big change would go through now; a 403 with `ConfirmRequired` when it wouldn't. */
	checkConfirmed: () => call<{ ok: true }>('/api/account/confirm'),
	startConfirm: () => call<StartResponse>('/api/account/confirm/start', 'POST'),
	confirm: (proof: ConfirmRequest) => call<{ ok: true }>('/api/account/confirm', 'POST', proof),
	/** A new key for an authenticator app; the one in use stays until `finishSecondStep`. */
	startSecondStep: () => call<SecondStepKey>('/api/account/second-step/start', 'POST'),
	finishSecondStep: (code: string) =>
		call<SecondStepSetUp>('/api/account/second-step/finish', 'POST', { code }),
	enterSecondStep: (code: string) =>
		call<{ ok: true }>('/api/account/second-step/enter', 'POST', { code }),
	startEmailChange: (email: string) =>
		call<StartResponse>('/api/account/email/start', 'POST', { email }),
	verifyEmailChange: (email: string, code: string) =>
		call<UserResponse>('/api/account/email/verify', 'POST', { email, code }).then((r) => r.user),
	setUsername: (username: string) =>
		call<UserResponse>('/api/account/username', 'PUT', { username }).then((r) => r.user),
	setIcon: (icon: string | null) =>
		call<UserResponse>('/api/account/icon', 'PUT', { icon }).then((r) => r.user),
	noticeSeen: (id: number) =>
		call<UserResponse>(NOTICE_SEEN_API, 'POST', { id }).then((r) => r.user),
	setAdult: (adult: boolean) =>
		call<UserResponse>('/api/account/adult', 'PUT', { adult } satisfies SetAdultRequest).then(
			(r) => r.user
		),
	acceptPolicy: (acceptPrivacy: string) =>
		call<UserResponse>(ACCEPT_POLICY_API, 'PUT', {
			acceptPrivacy
		} satisfies AcceptPolicyRequest).then((r) => r.user),
	ratingProgress: () => call<RatingProgress>(STORYTELLER_RATING_API),
	setPassword: (password: string) =>
		call<UserResponse>('/api/account/password', 'PUT', { password }).then((r) => r.user),
	/** Everything stored for the account, for "Download my data". */
	async exportData(): Promise<unknown> {
		const data = await call<unknown>(EXPORT_PATH);
		// It arrives in pieces: one cut off part way isn't JSON, and must not be saved as the data.
		if (data === undefined) throw new AccountApiError(t('account.api.unreachable'), 0);
		return data;
	},
	/** Keeps a picture or sound under its SHA-256; one the account already has is left as it is. */
	async putFile(hash: string, bytes: Blob | Uint8Array<ArrayBuffer>): Promise<void> {
		const response = await reachFile(hash, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/octet-stream' },
			// A Blob would send its own type.
			body: bytes instanceof Blob ? await bytes.arrayBuffer() : bytes
		});
		if (!response.ok) throw fileError(response);
	},
	/** The bytes of a picture or sound; undefined when the account no longer has it. */
	async getFile(hash: string): Promise<ArrayBuffer | undefined> {
		const response = await reachFile(hash);
		if (response.status === 404) return undefined;
		if (!response.ok) throw fileError(response);
		return response.arrayBuffer();
	},
	deleteAccount: () => call<{ ok: true }>('/api/account', 'DELETE'),
	listDocs: <T>(kind: DocKind) =>
		call<{ docs: ProfileDoc<T>[] }>(`/api/account/docs/${kind}`).then((r) => r.docs),
	/** Pushes queued changes and pulls what changed since `since`, in one request. */
	sync: (request: SyncRequest) => call<SyncResponse>(SYNC_PATH, 'POST', request),
	putDoc: <T>(kind: DocKind, id: string, request: PutDocRequest) =>
		call<ProfileDoc<T>>(`/api/account/docs/${kind}/${encodeURIComponent(id)}`, 'PUT', request),
	/** API keys (account-keys.ts): listed without their text, which only `createKey` returns. */
	keys: () => call<KeysResponse>(KEYS_PATH).then((r) => r.keys),
	createKey: (request: KeyRequest) => call<CreateKeyResponse>(KEYS_PATH, 'POST', request),
	updateKey: (id: string, request: KeyRequest) =>
		call<{ info: AccountKey }>(`${KEYS_PATH}/${encodeURIComponent(id)}`, 'PUT', request).then(
			(r) => r.info
		),
	revokeKey: (id: string) =>
		call<{ ok: true }>(`${KEYS_PATH}/${encodeURIComponent(id)}/revoke`, 'POST'),
	webhooks: () => call<WebhooksResponse>(WEBHOOKS_API).then((r) => r.webhooks),
	createWebhook: (request: WebhookRequest) =>
		call<CreateWebhookResponse>(WEBHOOKS_API, 'POST', request),
	updateWebhook: (id: string, request: WebhookRequest) =>
		call<{ info: Webhook }>(`${WEBHOOKS_API}/${id}`, 'PUT', request).then((r) => r.info),
	switchWebhook: (id: string, on: boolean) =>
		call<{ info: Webhook }>(`${WEBHOOKS_API}/${id}/switch`, 'POST', { on }).then((r) => r.info),
	deleteWebhook: (id: string) => call<{ ok: true }>(`${WEBHOOKS_API}/${id}/delete`, 'POST')
};
