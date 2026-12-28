import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';

/** On the end of a shared room link: open Join game, not the player view. */
const PICK = '#pick';

/**
 * The room's one link and QR (Trevor, 2026-10-26: "if we just make it open the join screen,
 * then a second QR code for spoilers is unnecessary"): Join game with the code filled in, so
 * whoever scans it picks Join as player, Grim view or Public Town. The code is in the path,
 * where the server can read it, so a chat app the link is pasted into shows which game it is
 * (worker/link-preview.ts; Trevor, 2026-12-22). `openSharedRoomLink` makes it Join game's own
 * address as the app starts; an app too old to know that opens the player view, which joins too.
 */
export function roomJoinLink(code: string): string {
	return `${location.origin}${resolve('/join/[code]', { code })}${PICK}`;
}

/**
 * Join game with the code filled in, for a link inside the app such as a friend's invite (plan
 * F4). The code rides in the hash, which never reaches the server.
 */
export function roomJoinPath(code: string): ResolvedPathname {
	return `${resolve('/join-game')}#${code}` as ResolvedPathname;
}

/** The room code in Join game's own address (`/join-game#<code>`), or null when its hash is anything else. */
export function roomInJoinHash(hash: string): string | null {
	return normaliseRoomCode(hash.slice(1));
}

/** Whether an address holds one frame of an animated code (core/codes/qr-frames.ts). */
export function isCodeFrame(hash: string): boolean {
	return /[#&]q=/.test(hash);
}

/**
 * The tab an address asks Join game for: `#public` the listed games; `#private`, a room's code, or one
 * frame of an animated code, the code form. Undefined when it asks for neither.
 */
export function joinTabInHash(hash: string): 'private' | 'public' | undefined {
	if (hash === '#public') return 'public';
	return hash === '#private' || roomInJoinHash(hash) || isCodeFrame(hash) ? 'private' : undefined;
}

/** Join game's address for a shared room link; undefined for any other address. */
export function sharedRoomPath(url: Pick<URL, 'pathname' | 'hash'>): ResolvedPathname | undefined {
	if (url.hash !== PICK) return undefined;
	const code = normaliseRoomCode(/\/join\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? '');
	return code ? roomJoinPath(code) : undefined;
}

/**
 * Before the app reads its address: a shared room link becomes Join game's own, in place, so
 * nothing loads twice and Back from the game leads to Join game.
 */
export function openSharedRoomLink(): void {
	const path = sharedRoomPath(location);
	if (path) history.replaceState(history.state, '', path);
}
