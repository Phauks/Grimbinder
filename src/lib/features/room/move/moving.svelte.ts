/**
 * Going on in our app from a browser on the same computer, or back, before or during a game
 * (core/sync/room-move.ts; Trevor, 2026-12-26). This half is always loaded: the room's sockets
 * tell it what they hear. What is taken along is in `move-box.ts`, loaded when someone moves.
 */
import { randomHex } from '#lib/core/codes/random-hex.ts';
import {
	lockBox,
	MAX_BOX_BYTES,
	movedLink,
	moveLink,
	movePath,
	OFFER_MS,
	openBox,
	parseMovedHash,
	parseMoveHash,
	ticketOf,
	type MoveAbout,
	type MoveAsked,
	type MoveClaim,
	type MoveLook,
	type MoveOffered
} from '#lib/core/sync/room-move.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room-protocol.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { offersApp, openInApp } from '#lib/ui/app-here.ts';
import { ownApp } from '#lib/ui/own-app.ts';
import { roomJoinPath } from '../join-link.ts';
import { movedRooms } from './moved-rooms.ts';

/** A socket of this device as someone in a room. */
export interface RoomSide {
	readonly code: string;
	readonly role: 'host' | 'player';
	send(message: ClientMessage): boolean;
}

/**
 * What covers the page: they went on in the other one (`away`), which doesn't answer (`closed`),
 * or a link asks to bring their game here (`asks`), or this one is taking their place (`taking`),
 * or the link had run out (`expired`), or there was no connection (`failed`).
 */
export type MoveStage = 'away' | 'closed' | 'asks' | 'taking' | 'expired' | 'failed';

let stage = $state<MoveStage>();
let room = $state<string>();
/** The link that asks, and what the question says of it. */
interface Asked extends MoveOffered {
	/** The room this device runs, which theirs takes the place of. */
	replaces?: string;
	/** The game, once the room has said; null when there was no answer. */
	about?: MoveAbout | null;
}
let asked = $state.raw<Asked>();
/** What the question came over. */
let before: { stage?: MoveStage; room?: string } = {};
/** The link this page just opened. */
let offer: { code: string; ticket: string; secret: string; until: number } | undefined;
/** What went along in the box last sent, for coming back: ours once the room says they moved. */
let sent: { code: string; back: string } | undefined;
// Not shown anywhere, so not reactive.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const sides = new Set<RoomSide>();

/** This page, with its hash, where Join game and the Room keep their code. */
export const pageNow = (): string => location.pathname + location.search + location.hash;

const sidesOf = (code: string) => [...sides].filter((side) => side.code === code);

/** On a computer, where the two are side by side; a phone's links open the app by themselves. */
const COMPUTERS: readonly string[] = ['windows', 'macos', 'linux'];

/** Locks everything of theirs in the room for the side that asked, and hands it to the room. */
async function handOver(code: string, asked: MoveAsked): Promise<void> {
	const secret = asked.ticket
		? offer?.ticket === asked.ticket && offer.secret
		: movedRooms.of(code)?.back;
	if (!secret) return;
	const { packMove } = await import('./move-box.ts');
	const back = randomHex(32);
	const roles = sidesOf(code).map((side) => side.role);
	const box = await lockBox(await packMove(code, roles, back, pageNow()), secret, asked.nonce);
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
	return (await import('./move-box.ts')).unpackMove(code, text, place, bringing);
}

export const moving = {
	get stage(): MoveStage | undefined {
		return stage;
	},

	/** Whether there is a place to ask back; not after a link that didn't work. */
	get returns(): boolean {
		return room !== undefined;
	},

	/** Whether someone can go on in the other one from here. */
	get offered(): boolean {
		const app = ownApp();
		return app ? COMPUTERS.includes(app.system) : offersApp();
	},

	/** This device is in a room as `side`, until the returned function runs. */
	joined(side: RoomSide): () => void {
		sides.add(side);
		return () => sides.delete(side);
	},

	/** `side` is connected, or again: a link opened a moment ago still works. */
	opened(side: RoomSide): void {
		if (offer?.code !== side.code || offer.until < Date.now()) return;
		side.send({ type: 'move-offer', ticket: offer.ticket });
	},

	/** What the room says of moving; false for its other messages. */
	hear(side: RoomSide, message: ServerMessage): boolean {
		if (message.type === 'refused' && message.reason === 'moved') {
			if (stage !== undefined) return false;
			stage = 'away';
			if (sent?.code === side.code) movedRooms.keep(sent);
			// Loaded afresh with no game behind it, so its call, camera and sounds stop.
			keepLeft(pageNow());
			goTo(movedLink(side.code));
			return false;
		}
		if (message.type !== 'move-asked') return false;
		handOver(side.code, message).catch((e: unknown) => void reportError(e, { area: 'room' }));
		return true;
	},

	/** Opens room `code` in the other one, which takes their place once it is there. */
	async go(code: string): Promise<void> {
		const secret = randomHex(32);
		offer = { code, secret, ticket: await ticketOf(secret), until: Date.now() + OFFER_MS };
		for (const side of sidesOf(code)) this.opened(side);
		const { bringing } = await import('./move-box.ts');
		openThere(moveLink(code, secret, bringing(sidesOf(code).map((side) => side.role))));
	},

	/** Opens room `code` in the other one, for someone not in it here. */
	join: (code: string): void => openThere(roomJoinPath(code)),

	/** The page that says they went on in the other one, by its address. */
	left(url: URL): void {
		const code = parseMovedHash(url.hash);
		if (!code || stage !== undefined) return;
		room = code;
		stage = 'away';
	},

	/** What the question asks about, while it shows. */
	get asked(): Asked | undefined {
		return stage === 'asks' ? asked : undefined;
	},

	/**
	 * The page opened with a link from the other one: asks first, and nothing on this device
	 * changes before the answer.
	 */
	async take(url: URL): Promise<void> {
		const link = parseMoveHash(url.hash);
		if (!link || stage === 'taking') return;
		// Out of the address bar and the history: it is used once.
		if (location.hash === url.hash) history.replaceState(history.state, '', '/');
		const { otherRoomHere } = await import('./move-box.ts');
		if (stage !== 'asks') before = { stage, room };
		const question = {
			...link,
			...(link.bringing.runs && { replaces: otherRoomHere(link.code) })
		};
		asked = question;
		stage = 'asks';
		const answer = await ask(link.code, { ticket: await ticketOf(link.secret), look: true });
		const about = answer?.ok ? ((await answer.json()) as MoveAbout) : null;
		// Answered already, or another link asks now.
		if (stage !== 'asks' || asked !== question) return;
		if (answer?.status === 404) {
			room = undefined;
			stage = 'expired';
		} else asked = { ...question, about };
	},

	/** "Not now": everything here is as it was, and their game goes on where it is. */
	notNow(): void {
		({ stage, room } = before);
		asked = undefined;
	},

	/** "Play here", to the question: takes their place, and goes on here. */
	async yes(): Promise<void> {
		const link = asked;
		if (!link || stage !== 'asks') return;
		stage = 'taking';
		room = undefined;
		const place = randomHex(16);
		const answer = await ask(link.code, { place, ticket: await ticketOf(link.secret) });
		if (answer && !answer.ok) return void (stage = 'expired');
		try {
			if (answer) return goTo(await unpack(link, answer, place));
		} catch (e) {
			void reportError(e, { area: 'room', notify: false });
		}
		stage = 'failed';
	},

	/** "Play here instead": their place comes back, with what they did over there. */
	async comeBack(): Promise<void> {
		const code = room;
		if (!code) return;
		const anyway = stage === 'closed';
		stage = 'taking';
		const { keysIn } = await import('./move-box.ts');
		const nonce = randomHex(16);
		const place = randomHex(16);
		const answer = await ask(code, {
			place,
			keys: keysIn(code),
			nonce,
			...(anyway && { anyway })
		});
		if (answer?.status === 409) return void (stage = 'closed');
		if (!answer?.ok) return void (stage = 'failed');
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
			stage = 'failed';
		}
	},

	/** Leaves the game where it is, for Home. */
	leave(): void {
		goTo('/');
	}
};
