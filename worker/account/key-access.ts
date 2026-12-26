/** What `/api/account` answers a request with an API key (account-keys.ts has the permissions). */
import {
	docPart,
	KEY_SELF_API,
	NAMED_DOCS,
	partScope,
	type KeySelfResponse
} from '../../src/lib/core/protocol/account/account-keys.ts';
import { fileOfPath } from '../../src/lib/core/protocol/account/account-files.ts';
import {
	isDocKind,
	type DocKind,
	type ProfileDoc
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import {
	keyedProfileBody,
	PLAYER_DOC,
	profileWords
} from '../../src/lib/core/protocol/account/keyed-profile.ts';
import {
	FEEDBACK_API,
	keyedFeedback,
	type KeyedFeedbackGames
} from '../../src/lib/core/protocol/history/keyed-feedback.ts';
import {
	isPlayedGame,
	keyedPlayed,
	PLAYED_API,
	type KeyedPlayedGames
} from '../../src/lib/core/protocol/history/played-game.ts';
import { refuseWords } from '../stopped-words.ts';
import { roomForFiles } from '../storage-room.ts';
import { handleFile } from './file-routes.ts';
import { userStub, type AccountUser } from './objects.ts';
import {
	fail,
	getRequester,
	handleDocs,
	json,
	keyRequester,
	requesterMay,
	type Env
} from './routes.ts';

/**
 * What a key may do under `/api/account`: read the documents of the Library, Profile and
 * Settings (`<part>:read`) or change them (`<part>:write`), the same for the files the Library's
 * pictures name, and read the games it played in and the feedback on those it ran.
 */
export async function handleKeyRequest(request: Request, env: Env): Promise<Response> {
	const url = new URL(request.url);
	// A key may always ask about itself: its account's id and username, and its own settings.
	// Never the email address or the account's other keys (Trevor, 2026-12-23).
	if (url.pathname === KEY_SELF_API) {
		if (request.method !== 'GET') return fail(405, 'Method not allowed');
		const keyed = await keyRequester(request, env);
		const key = keyed && (await keyed.stub.keyInfo(keyed.keyId, Date.now()));
		if (!keyed || !key) return fail(401, 'This key isn’t valid.');
		return json({
			account: { id: keyed.requester.userId, username: keyed.requester.user.username },
			key
		} satisfies KeySelfResponse);
	}
	// What a picture's document names is a file of its own, so the same permission covers it.
	const file = fileOfPath(url.pathname);
	if (file) {
		const need = partScope('library', 'pictures', request.method === 'GET' ? 'read' : 'write');
		const reader = await getRequester(request, env, need);
		return reader
			? handleFile(request, userStub(env, reader.userId), file, () =>
					roomForFiles(env, url, reader.userId)
				)
			: fail(401, 'This key isn’t valid, or can’t do this with pictures.');
	}
	if (url.pathname === PLAYED_API) return handleKeyPlayed(request, env);
	if (url.pathname === FEEDBACK_API) return handleKeyFeedback(request, env);
	const docs = /^\/api\/account\/docs\/([a-z-]+)(?:\/([^/]+))?$/.exec(url.pathname);
	const kind = docs?.[1] ?? '';
	return docs && isDocKind(kind)
		? handleKeyDocs(request, env, kind, docs[2])
		: fail(403, 'An API key can’t do this.');
}

/** An account's documents of one kind. Workers RPC typing can't express `unknown` bodies. */
const docsOf = async <T = unknown>(user: DurableObjectStub<AccountUser>, kind: DocKind) =>
	(await user.listDocs(kind)) as unknown as ProfileDoc<T>[];

/** `handleDocs` with a key: only the documents of the parts it may read or change. */
async function handleKeyDocs(
	request: Request,
	env: Env,
	kind: DocKind,
	id: string | undefined
): Promise<Response> {
	const access = request.method === 'GET' ? 'read' : 'write';
	const requester = (await keyRequester(request, env))?.requester;
	const may = (doc: string) => {
		const at = docPart(kind, doc);
		return !!at && !!requester && requesterMay(requester, partScope(at.area, at.part, access));
	};
	const named = NAMED_DOCS[kind];
	const reached = id === undefined ? Object.keys(named ?? { all: '' }) : [id];
	if (!reached.some((doc) => docPart(kind, doc))) return fail(403, 'An API key can’t do this.');
	if (!requester || !reached.some(may)) {
		return fail(
			401,
			access === 'read'
				? 'This key isn’t valid, or can’t read this part of the account.'
				: 'This key isn’t valid, or can’t change this part of the account.'
		);
	}
	const user = userStub(env, requester.userId);
	if (named && id === undefined && access === 'read') {
		return json({ docs: (await docsOf(user, kind)).filter((doc) => may(doc.id)) });
	}
	if (kind === 'profile' && id !== undefined && access === 'write') {
		return handleDocs(request, user, kind, id, async (change) => {
			if (change.deleted === true) {
				return id === PLAYER_DOC ? fail(403, 'An API key can’t delete this.') : change;
			}
			const kept = (await docsOf(user, kind)).find((doc) => doc.id === id);
			// Refused here as well as where it is saved, so what is kept from this copy is still
			// the newest when the save goes through.
			if ((kept?.rev ?? 0) !== change.baseRev) {
				const none: ProfileDoc = { id, kind, rev: 0, updatedAt: 0, deleted: true };
				return json(kept ?? none, 409);
			}
			const body = keyedProfileBody(id, change.body, kept?.body);
			if (body === undefined) return fail(400, 'Bad document.');
			// The app checks these where they are typed, which a key's never are.
			const { flavour, details, links } = id === PLAYER_DOC ? profileWords(body) : {};
			return refuseWords(flavour, details, links) ?? { ...change, body };
		});
	}
	// Write includes read, so a writer may have the server's copy back after a clash.
	return handleDocs(request, user, kind, id);
}

/** `GET /api/account/history/feedback` with a key: what players said of the games it ran. */
async function handleKeyFeedback(request: Request, env: Env): Promise<Response> {
	if (request.method !== 'GET') return fail(405, 'Method not allowed');
	const reader = await getRequester(request, env, 'history.feedback:read');
	if (!reader) return fail(401, 'This key isn’t valid, or can’t read your feedback.');
	const docs = await docsOf(userStub(env, reader.userId), 'feedback');
	return json({
		games: docs
			.filter(({ deleted }) => !deleted)
			.map(({ body }) => keyedFeedback(body))
			.filter(({ feedback }) => feedback.length > 0)
	} satisfies KeyedFeedbackGames);
}

/** `GET /api/account/history` with a key: the games its account played in, newest first. */
async function handleKeyPlayed(request: Request, env: Env): Promise<Response> {
	if (request.method !== 'GET') return fail(405, 'Method not allowed');
	const reader = await getRequester(request, env, 'history.games:read');
	if (!reader) return fail(401, 'This key isn’t valid, or can’t read your game history.');
	const docs = await docsOf<{ type?: unknown; item?: unknown }>(
		userStub(env, reader.userId),
		'record'
	);
	const played = docs.flatMap(({ body }) => (body?.type === 'played' ? [body.item] : []));
	return json({
		games: played
			.filter(isPlayedGame)
			.sort((a, b) => b.endedAt - a.endedAt)
			.map(keyedPlayed)
	} satisfies KeyedPlayedGames);
}
