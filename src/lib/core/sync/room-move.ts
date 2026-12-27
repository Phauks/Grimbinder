/**
 * Moving between a browser and our own app on one computer, before or during a game (Trevor,
 * 2026-12-26: "a proper transfer as well if one starts in one and moves to the other"). To a room
 * they are two devices, each with its own keys and notes, so the side being left hands those over:
 *
 * 1. It tells the room a ticket (`move-offer`), and opens the other side with a link that holds
 *    the secret the ticket was made from.
 * 2. The other side shows the room the ticket, once, and the room asks for the box (`move-asked`).
 * 3. The side being left locks everything into it with the link's secret. The room passes it on
 *    without keeping it or being able to open it, and from then on lets only the new side in.
 *
 * Coming back ("Play here instead") needs no link: both sides kept a secret from the last move,
 * and the one that wants the seat back shows its own keys.
 */
import { sha256Hex } from '../codes/hash.ts';
import type { GamePhase } from '../rules/game-phase.ts';

/** How long a link opens the other side: the browser asks first whether it may. */
export const OFFER_MS = 2 * 60_000;
/** How long the side being left has to answer. */
export const BOX_MS = 15_000;
/** A box at most: a long game's log, packed. */
export const MAX_BOX_BYTES = 8 * 1024 * 1024;

/** A ticket, a place, or what a box is locked for: 32 bytes or fewer in hex. */
export const isMoveId = (value: unknown): value is string =>
	typeof value === 'string' && /^[0-9a-f]{16,64}$/.test(value);

/** What the side that wants the seat asks the room (`movePath`). */
export interface MoveClaim {
	/** Which browser or app this is (`hello`'s `place`). */
	place: string;
	/** From a link: the ticket its secret makes. */
	ticket?: string;
	/** Coming back: this side's keys in the room, and a new number to lock the box with. */
	keys?: string[];
	nonce?: string;
	/** Coming back though the other side doesn't answer, to the game as it was left here. */
	anyway?: true;
}

/** Asked with a link's ticket before its question is answered, which leaves the ticket as it was. */
export interface MoveLook {
	ticket: string;
	look: true;
}

/**
 * The game a link is for, so its person knows it before saying yes (Trevor, 2026-12-27: "Show
 * details relating to the game that you are going to continue"). The room says it, never the
 * link, whose words anyone could write; only what they already see there, and no secret.
 */
export interface MoveAbout {
	/** The game's own name, and its script's. */
	game?: string;
	script?: string;
	storyteller?: string;
	seats?: number;
	seated?: number;
	now?: GamePhase;
	/** The name they play under. */
	you?: string;
	/** They run the room. */
	runs?: true;
}

/** To the side being left: lock the box, and put it at `movePath(code, id)`. */
export interface MoveAsked {
	type: 'move-asked';
	id: string;
	ticket?: string;
	nonce?: string;
}

export const movePath = (code: string, id?: string): string =>
	`/api/room/${code}/move${id ? `/${id}` : ''}`;

export function parseMovePath(path: string): { code: string; id?: string } | undefined {
	const match = path.match(/^\/api\/room\/([^/]+)\/move(?:\/([0-9a-f-]{36}))?$/);
	return match ? { code: match[1], ...(match[2] && { id: match[2] }) } : undefined;
}

/** What the room is told of a link's secret, which it can't work back from. */
export const ticketOf = async (secret: string): Promise<string> =>
	(await sha256Hex(`move-ticket:${secret}`)).slice(0, 48);

/** What a link says it brings, for the other side to ask before it takes any of it. */
export interface Bringing {
	/** Their microphone or camera is on in the room's call. */
	mic?: boolean;
	camera?: boolean;
	/** They run the room, so its whole game comes. */
	runs?: boolean;
}

const HASH = /^#move=(\d{6})\.([0-9a-f]{64})(?:\.(m?c?r?))?$/;

/** The page that takes the seat, with the secret in the part of a link no server is sent. */
export function moveLink(
	code: string,
	secret: string,
	{ mic, camera, runs }: Bringing = {}
): string {
	const says = `${mic ? 'm' : ''}${camera ? 'c' : ''}${runs ? 'r' : ''}`;
	return `/#move=${code}.${secret}${says && `.${says}`}`;
}

export interface MoveOffered {
	code: string;
	secret: string;
	bringing: Bringing;
}

export function parseMoveHash(hash: string): MoveOffered | undefined {
	const [match, code, secret, says = ''] = hash.match(HASH) ?? [];
	if (!match) return undefined;
	const bringing = {
		mic: says.includes('m'),
		camera: says.includes('c'),
		runs: says.includes('r')
	};
	return { code, secret, bringing };
}

/** The page that says the game in room `code` went on in the other one. */
export const movedLink = (code: string): string => `/#moved=${code}`;

export const parseMovedHash = (hash: string): string | undefined =>
	hash.match(/^#moved=(\d{6})$/)?.[1];

const NONCE_BYTES = 12;

async function boxKey(secret: string, nonce: string): Promise<CryptoKey> {
	const bytes = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(`move-box:${secret}:${nonce}`)
	);
	return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** `text` locked with a secret both sides have, and the nonce of a way back. */
export async function lockBox(text: string, secret: string, nonce = ''): Promise<Uint8Array> {
	const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
	const key = await boxKey(secret, nonce);
	const locked = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv },
		key,
		new TextEncoder().encode(text)
	);
	const box = new Uint8Array(NONCE_BYTES + locked.byteLength);
	box.set(iv);
	box.set(new Uint8Array(locked), NONCE_BYTES);
	return box;
}

/** Undefined when it was locked with another secret, or damaged. */
export async function openBox(
	box: ArrayBuffer,
	secret: string,
	nonce = ''
): Promise<string | undefined> {
	if (box.byteLength <= NONCE_BYTES) return undefined;
	const iv = new Uint8Array(box, 0, NONCE_BYTES);
	try {
		const key = await boxKey(secret, nonce);
		const plain = await crypto.subtle.decrypt(
			{ name: 'AES-GCM', iv },
			key,
			new Uint8Array(box, NONCE_BYTES)
		);
		return new TextDecoder().decode(plain);
	} catch {
		return undefined;
	}
}
