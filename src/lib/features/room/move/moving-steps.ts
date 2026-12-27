/**
 * The steps of going on in our app from a browser, or back (moving.svelte.ts, which loads this when
 * someone moves). What is taken along is in `move-box.ts`, which needs most of the app: loaded from
 * here, so no page lists its files.
 */
import { randomHex } from '#lib/core/codes/random-hex.ts';
import {
	movedLink,
	moveLink,
	parseMoveHash,
	type MoveOffered
} from '#lib/core/sync/room-move-links.ts';
import {
	lockBox,
	MAX_BOX_BYTES,
	movePath,
	OFFER_MS,
	openBox,
	ticketOf,
	type MoveAbout,
	type MoveAsked,
	type MoveClaim,
	type MoveLook
} from '#lib/core/sync/room-move.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { openInApp } from '#lib/ui/app-here.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { ownApp } from '#lib/ui/own-app.ts';
import { roomJoinPath } from '../join-link.ts';
import { movedRooms } from './moved-rooms.ts';
import { move } from './moving.svelte.ts';

const theBox = () => import('./move-box.ts');

/** What the question came over. */
let before: typeof move.now = {};
/** What went along in the box last sent, for coming back: ours once the room says they moved. */
let sent: { code: string; back: string } | undefined;

/** This page, with its hash, where Join game and the Room keep their code. */
const pageNow = (): string => location.pathname + location.search + location.hash;

const rolesIn = (code: string) =>
	[...move.sides].filter((side) => side.code === code).map((side) => side.role);

/** Locks everything of theirs in the room for the side that asked, and hands it to the room. */
export async function handOver(code: string, asked: MoveAsked): Promise<void> {
	const secret = asked.ticket
		? move.offer?.ticket === asked.ticket && move.offer.secret
		: movedRooms.of(code)?.back;
	if (!secret) return;
	const { packMove } = await theBox();
	const back = randomHex(32);
	const box = await lockBox(
		await packMove(code, rolesIn(code), back, pageNow()),
		secret,
		asked.nonce
	);
	if (box.byteLength > MAX_BOX_BYTES) throw new Error('Too much to move');
	sent = { code, back };
	if (!movedRooms.of(code)) movedRooms.keep(sent);
	const put = await fetchWithTimeout(movePath(code, asked.id), {
		method: 'PUT',
		body: box as BodyInit,
		timeoutMs: SLOW_FETCH_TIMEOUT_MS
	}).catch(() => undefined);
	if (put?.ok) movedRooms.keep(sent);
	// Nobody moved: the other side still has what it had. With no answer, `hear` learns which it is,
	// as this page often leaves before one arrives.
	else if (put) sent = undefined;
}

/** The page this tab left a game on, for coming back to. */
const LEFT = 'grim-games:moved-from';
function keepLeft(path: string): void {
	try {
		sessionStorage.setItem(LEFT, path);
	} catch {
		// Back to Join game with the room's code, then.
	}
}
function leftAt(): string | undefined {
	try {
		return sessionStorage.getItem(LEFT) ?? undefined;
	} catch {
		return undefined;
	}
}

/** Loads a page afresh, so every screen starts from what was just brought here. */
function goTo(path: string): void {
	// Not the browser's "Leave site?": nothing here is lost.
	addEventListener('beforeunload', (event) => event.stopImmediatePropagation(), { capture: true });
	// Going to a page this one is already on, but for its hash, wouldn't load it.
	history.replaceState(null, '', path);
	location.reload();
}

/** Opens a page of the site in the other one. */
function openThere(path: string): void {
	// Our app opens a new window's page in the person's own browser.
	if (ownApp()) window.open(location.origin + path, '_blank', 'noopener');
	else openInApp(path);
}

/** Asks the room for their place, or of it: the answer, or undefined without a connection. */
const ask = (code: string, claim: MoveClaim | MoveLook): Promise<Response | undefined> =>
	fetchWithTimeout(movePath(code), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(claim),
		timeoutMs: SLOW_FETCH_TIMEOUT_MS
	}).catch(() => undefined);

/** Puts what `answer` holds in place here; where to go on. */
async function unpack(
	{ code, secret, bringing }: Pick<MoveOffered, 'code' | 'secret'> & Partial<MoveOffered>,
	answer: Response,
	place: string,
	nonce?: string
): Promise<string> {
	const text = await openBox(await answer.arrayBuffer(), secret, nonce);
	if (text === undefined) throw new Error('Locked with another secret');
	return (await theBox()).unpackMove(code, text, place, bringing);
}

/** The room says they went on in the other one. */
export function wentAway(code: string): void {
	if (sent?.code === code) movedRooms.keep(sent);
	// Loaded afresh with no game behind it, so its call, camera and sounds stop.
	keepLeft(pageNow());
	goTo(movedLink(code));
}

export async function go(code: string): Promise<void> {
	const secret = randomHex(32);
	const offer = { code, secret, ticket: await ticketOf(secret), until: Date.now() + OFFER_MS };
	move.offer = offer;
	for (const side of move.sides)
		if (side.code === code) side.send({ type: 'move-offer', ticket: offer.ticket });
	const { bringing } = await theBox();
	openThere(moveLink(code, secret, bringing(rolesIn(code))));
}

export const join = (code: string): void => openThere(roomJoinPath(code));

export async function take(url: URL): Promise<void> {
	const link = parseMoveHash(url.hash);
	if (!link || move.now.stage === 'taking') return;
	// Out of the address bar and the history: it is used once.
	if (location.hash === url.hash) history.replaceState(history.state, '', '/');
	const { otherRoomHere } = await theBox();
	if (move.now.stage !== 'asks') before = move.now;
	const question = {
		...link,
		...(link.bringing.runs && { replaces: otherRoomHere(link.code) })
	};
	const asks = { ...move.now, stage: 'asks', asked: question } as const;
	move.set(asks);
	const answer = await ask(link.code, { ticket: await ticketOf(link.secret), look: true });
	const about = answer?.ok ? ((await answer.json()) as MoveAbout) : null;
	// Answered already, or another link asks now.
	if (move.now !== asks) return;
	if (answer?.status === 404) move.set({ stage: 'expired' });
	else move.set({ ...asks, asked: { ...question, about } });
}

/** "Not now": everything here is as it was, and their game goes on where it is. */
export const notNow = (): void => move.set(before);

/** "Play here", to the question: takes their place, and goes on here. */
export async function yes(): Promise<void> {
	const { stage, asked: link } = move.now;
	if (!link || stage !== 'asks') return;
	move.set({ stage: 'taking' });
	const place = randomHex(16);
	const answer = await ask(link.code, { place, ticket: await ticketOf(link.secret) });
	if (answer && !answer.ok) return move.set({ stage: 'expired' });
	try {
		if (answer) return goTo(await unpack(link, answer, place));
	} catch (e) {
		void reportError(e, { area: 'room', notify: false });
	}
	move.set({ stage: 'failed' });
}

/** "Play here instead": their place comes back, with what they did over there. */
export async function comeBack(): Promise<void> {
	const { stage, room: code } = move.now;
	if (!code) return;
	move.set({ stage: 'taking', room: code });
	const { keysIn } = await theBox();
	const nonce = randomHex(16);
	const place = randomHex(16);
	const answer = await ask(code, {
		place,
		keys: keysIn(code),
		nonce,
		...(stage === 'closed' && { anyway: true })
	});
	if (!answer?.ok)
		return move.set({ stage: answer?.status === 409 ? 'closed' : 'failed', room: code });
	const secret = movedRooms.of(code)?.back;
	try {
		const path =
			answer.status === 200 && secret
				? await unpack({ code, secret }, answer, place, nonce)
				: undefined;
		if (!path) movedRooms.keep({ code, back: secret ?? randomHex(32), place });
		goTo(path ?? leftAt() ?? `/join/${code}`);
	} catch (e) {
		void reportError(e, { area: 'room', notify: false });
		move.set({ stage: 'failed', room: code });
	}
}

/** Leaves the game where it is, for Home. */
export const leave = (): void => goTo('/');
