/** `/api/events…` (core/events/events.ts): the list, suggesting an event, and the admins' check. */
import {
	byDay,
	checkedEvent,
	EVENTS_ADD_API,
	EVENTS_API,
	EVENTS_APPROVE_API,
	EVENTS_REMOVE_API,
	eventPictures,
	eventWords,
	isChecked,
	isDone,
	isOver,
	mayApprove,
	MAX_EVENT_CHARS,
	MAX_WAITING_EACH,
	mayChange,
	parseEventPicture,
	readSaveEvent,
	savedEvents,
	type AppEvent,
	type EventsAnswer,
	type EventWriter,
	type KeyedEvent,
	type SavedEvent,
	type SaveRefusal,
	type StoredEvent,
	type WaitingEvent
} from '../../src/lib/core/events/events.ts';
import type { EventAction } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { isSuspended, userStub } from '../account/objects.ts';
import {
	getRequester,
	getUser,
	isKeyRequest,
	keyRequester,
	readBody,
	requesterMay,
	sameOriginJson,
	type Env
} from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { noStore, text } from '../http.ts';
import { passedState } from '../pictures/state.ts';
import { allowed } from '../rate-limits.ts';
import { reportBox } from '../report-box.ts';
import type { ShareEnv } from '../share.ts';
import { refuseWords } from '../stopped-words.ts';
import { readSent } from '../workshop-files.ts';
import { changeEvents, dropPictures, getPicture, putPicture, readEvents } from './store.ts';

export interface EventsEnv {
	/** Previews have none, so no events. */
	BUILD_FILES?: R2Bucket;
}
type RoutesEnv = Env & EventsEnv & Pick<ShareEnv, 'SHARE_CREATES'>;

const json = (value: unknown) => Response.json(value, { headers: noStore });
/** Any site's page may read the list; a browser sends no cookie with a question like that. */
const list = (value: EventsAnswer) =>
	Response.json(value, { headers: { ...noStore, 'Access-Control-Allow-Origin': '*' } });
const refuse = (status: number, error: string) =>
	Response.json({ error }, { status, headers: noStore });

const REFUSALS: Record<SaveRefusal, () => Response> = {
	gone: () => refuse(404, 'This event is gone.'),
	full: () => refuse(507, 'There’s no room for more events.'),
	waiting: () =>
		refuse(
			429,
			`You have ${MAX_WAITING_EACH} events waiting already. Try again once we’ve checked them.`
		)
};

async function writerOf(
	request: Request,
	env: RoutesEnv,
	url: URL
): Promise<EventWriter | undefined> {
	const auth = await getUser(request, env);
	return auth && { account: auth.userId, admin: await isAdmin(env, url, auth) };
}

async function usernames(env: RoutesEnv, ids: readonly (string | undefined)[]) {
	const known = [...new Set(ids)].filter((id) => id !== undefined);
	const found = await Promise.all(
		known.map(async (id) => [id, (await userStub(env, id).profile())?.username] as const)
	);
	return new Map(found);
}

/** What `reader` may see of the events. */
async function answer(
	env: RoutesEnv,
	events: readonly StoredEvent[],
	reader: EventWriter | undefined
): Promise<EventsAnswer> {
	const now = Date.now();
	const open = events.filter((event) => !isDone(event, now)).sort(byDay);
	const theirs = reader ? open.filter((each) => !isChecked(each) && mayChange(each, reader)) : [];
	const names = reader?.admin
		? await usernames(
				env,
				theirs.map(({ by }) => by)
			)
		: undefined;
	return {
		events: open.filter(isChecked),
		waiting: theirs.map(({ by, suggested, saved = 0, ...event }): WaitingEvent => {
			void suggested;
			const name = by && names?.get(by);
			return { ...event, saved, ...(name && { by: name }) };
		})
	};
}

/** The event anyone may read with this id, for its link's preview and a report about it. */
export async function shownEvent(env: EventsEnv, id: string): Promise<AppEvent | undefined> {
	const events = env.BUILD_FILES ? await readEvents(env.BUILD_FILES) : [];
	return events.filter(isChecked).find((event) => event.id === id && !isOver(event, Date.now()));
}

async function picture(
	request: Request,
	env: RoutesEnv,
	url: URL,
	{ id, hash }: { id: string; hash: string }
): Promise<Response> {
	const bucket = env.BUILD_FILES;
	const event = bucket && (await readEvents(bucket)).find((each) => each.id === id);
	const found =
		bucket && event && eventPictures(event).includes(hash)
			? await getPicture(bucket, hash)
			: undefined;
	if (!event || !found) return text('Not found', 404);
	const state = await passedState(env, found.bytes, hash);
	const open = isChecked(event) && state === 'fine';
	if (!open) {
		// One nobody has looked at yet, or that the picture check held: only for who may change it.
		const reader = state === 'removed' ? undefined : await writerOf(request, env, url);
		if (!reader || !mayChange(event, reader)) return text('Not found', 404);
	}
	return new Response(found.bytes, {
		headers: {
			'Content-Type': found.type,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'",
			// Its address names its bytes; a day, so one taken down is soon gone.
			'Cache-Control': open ? 'public, max-age=86400' : 'private, no-store'
		}
	});
}

/** The events after a change, and which one it was; or why there was none. */
type Changed = { events: StoredEvent[]; id: string } | Response;

const addLog = (env: RoutesEnv, { account }: EventWriter, action: EventAction, reason: string) =>
	reportBox(env).addLog({ at: Date.now(), admin: account, action, reason });

async function save(
	request: Request,
	env: RoutesEnv,
	bucket: R2Bucket,
	writer: EventWriter,
	keyed = false
): Promise<Changed> {
	if (!(await allowed(env, env.SHARE_CREATES, writer.account)))
		return refuse(429, 'Too many tries. Wait a minute, then try again.');
	if (await isSuspended(env, writer.account)) return refuse(403, 'Your account is suspended.');
	const now = Date.now();
	const asked = readSaveEvent(await readBody(request, MAX_EVENT_CHARS), now);
	const sent = asked && (await readSent(asked));
	if (!asked || !sent?.names) return refuse(400, 'Bad request');
	// The app draws a picture again before it sends it, so nothing but the picture is in the file.
	if (keyed && sent.added.size)
		return refuse(400, 'An API key can’t send pictures. Add them in the app.');
	const refused = refuseWords(...eventWords(asked));
	if (refused) return refused;
	// One it doesn't bring must be its own already: another event's isn't its to show.
	const old = (await readEvents(bucket)).find((event) => event.id === asked.id);
	const has = old && mayChange(old, writer) ? eventPictures(old) : [];
	if (eventPictures(sent.names).some((hash) => !sent.added.has(hash) && !has.includes(hash)))
		return refuse(400, 'Bad request');

	const { logo, pictures, ...words } = asked;
	void logo;
	void pictures;
	await Promise.all([...sent.added].map(([hash, bytes]) => putPicture(bucket, hash, bytes)));
	let result: ReturnType<typeof savedEvents> = 'gone';
	const events = await changeEvents(bucket, now, (before) => {
		result = savedEvents(before, { ...words, ...sent.names! }, writer, now);
		return typeof result === 'string' ? undefined : result.events;
	});
	const done = result as ReturnType<typeof savedEvents>;
	if (!events || typeof done === 'string') {
		const shown = new Set((await readEvents(bucket)).flatMap(eventPictures));
		await dropPictures(
			bucket,
			[...sent.added.keys()].filter((hash) => !shown.has(hash))
		);
		return REFUSALS[typeof done === 'string' ? done : 'gone']();
	}
	if (writer.admin) {
		await addLog(env, writer, asked.id ? 'event-changed' : 'event-added', asked.name);
		// Whoever suggested it is asked to approve the edit.
		const { by, edited, name } = events.find((event) => event.id === done.id)!;
		if (by && edited) {
			await userStub(env, by).moderate({ tell: { at: now, event: name, edited: done.id } });
		}
	}
	return { events, id: done.id };
}

/** Posts one, for an admin or for whoever approves the admins' edit of theirs; or takes one away. */
async function settle(
	request: Request,
	env: RoutesEnv,
	bucket: R2Bucket,
	writer: EventWriter,
	how: 'add' | 'approve' | 'remove'
): Promise<Changed> {
	const { id, saved } = (await readBody(request)) ?? {};
	const now = Date.now();
	const posting = how !== 'remove';
	const may = how === 'approve' ? mayApprove : mayChange;
	let old: StoredEvent | undefined;
	let changed = false;
	let theirs = false;
	const events = await changeEvents(bucket, now, (before) => {
		old = before.find((event) => event.id === id);
		if (!old || !may(old, writer)) return undefined;
		// Only what they looked at goes up.
		changed = posting && !isChecked(old) && old.saved !== saved;
		theirs = how === 'add' && old.edited !== undefined;
		if (changed || theirs) return undefined;
		return posting
			? before.map((event) => (event === old ? checkedEvent(event, now) : event))
			: before.filter((event) => event !== old);
	});
	const event = old as StoredEvent | undefined;
	if (changed) return refuse(409, 'It was changed since you opened it. Look at it again.');
	if (theirs) return refuse(409, 'Whoever suggested it hasn’t approved the edit yet.');
	if (!events || !event) return REFUSALS.gone();
	const { by, name } = event;
	if (writer.admin && how !== 'approve') {
		const waited = !isChecked(event);
		const action = posting ? 'event-added' : waited ? 'event-declined' : 'event-removed';
		await addLog(env, writer, action, name);
		// Whoever suggested it hears what became of it, unless they did it themselves.
		if (waited && by && by !== writer.account) {
			await userStub(env, by).moderate({
				tell: { at: now, event: name, ...(posting && { added: event.id }) }
			});
		}
	}
	return { events, id: event.id };
}

/**
 * With an API key: what its account suggested, beside the list. A key is never an admin here,
 * whoever's it is, so what it sends always waits for one to look at it in the app, and an edit of
 * it is approved in the app too, by the person.
 */
async function withKey(
	request: Request,
	env: RoutesEnv,
	bucket: R2Bucket | undefined,
	pathname: string
): Promise<Response> {
	if (request.method === 'GET' && pathname === EVENTS_API) {
		const keyed = await keyRequester(request, env);
		if (!keyed) return refuse(401, 'This key isn’t valid.');
		const { requester } = keyed;
		const reader = requesterMay(requester, 'events.suggested:read')
			? { account: requester.userId, admin: false }
			: undefined;
		return list(await answer(env, bucket ? await readEvents(bucket) : [], reader));
	}
	const saving = pathname === EVENTS_API;
	if (request.method !== 'POST' || (!saving && pathname !== EVENTS_REMOVE_API))
		return refuse(403, 'An API key can’t do this.');
	const requester = await getRequester(request, env, 'events.suggested:write');
	if (!requester) return refuse(401, 'This key isn’t valid, or can’t suggest events.');
	if (!bucket) return refuse(503, 'This site doesn’t keep events.');
	const writer = { account: requester.userId, admin: false };
	const done = saving
		? await save(request, env, bucket, writer, true)
		: await settle(request, env, bucket, writer, 'remove');
	return done instanceof Response ? done : json({ ok: true, id: done.id } satisfies KeyedEvent);
}

const HOW: Readonly<Record<string, 'add' | 'approve' | 'remove' | undefined>> = {
	[EVENTS_ADD_API]: 'add',
	[EVENTS_APPROVE_API]: 'approve',
	[EVENTS_REMOVE_API]: 'remove'
};

/** Undefined for other paths. */
export async function handleEvents(
	request: Request,
	env: RoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const { pathname } = url;
	if (pathname !== EVENTS_API && !pathname.startsWith(`${EVENTS_API}/`)) return undefined;
	const { method } = request;
	const wanted = parseEventPicture(pathname);
	if (wanted) {
		return method === 'GET' ? picture(request, env, url, wanted) : text('Method not allowed', 405);
	}
	const bucket = env.BUILD_FILES;
	if (isKeyRequest(request)) return withKey(request, env, bucket, pathname);
	if (method === 'GET' && pathname === EVENTS_API) {
		const [events, reader] = await Promise.all([
			bucket ? readEvents(bucket) : [],
			writerOf(request, env, url)
		]);
		return list(await answer(env, events, reader));
	}
	if (method !== 'POST') return refuse(405, 'Method not allowed');
	if (!sameOriginJson(request, url)) return refuse(403, 'This request must come from the app.');
	const writer = await writerOf(request, env, url);
	if (!writer) return refuse(401, 'Sign in first.');
	if (!bucket) return refuse(503, 'This site doesn’t keep events.');
	const saving = pathname === EVENTS_API;
	const how = HOW[pathname];
	if (!saving && !how) return text('Not found', 404);
	if (how === 'add' && !writer.admin) return text('Not found', 404);
	if (how === 'approve' && (await isSuspended(env, writer.account)))
		return refuse(403, 'Your account is suspended.');
	const done = how
		? await settle(request, env, bucket, writer, how)
		: await save(request, env, bucket, writer);
	if (done instanceof Response) return done;
	const now = await answer(env, done.events, writer);
	return json(saving ? ({ ...now, saved: done.id } satisfies SavedEvent) : now);
}

/** What an account suggested that no admin has looked at yet, for "Download my data". */
export async function suggestedEvents(env: EventsEnv, account: string): Promise<StoredEvent[]> {
	const events = env.BUILD_FILES ? await readEvents(env.BUILD_FILES) : [];
	return events.filter((event) => event.by === account);
}

/** Drops them, when the account goes. */
export async function forgetSuggested(env: EventsEnv, account: string): Promise<void> {
	if (!env.BUILD_FILES || !(await suggestedEvents(env, account)).length) return;
	await changeEvents(env.BUILD_FILES, Date.now(), (events) =>
		events.filter((event) => event.by !== account)
	);
}
