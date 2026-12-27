/**
 * The program that carries a room's call on this computer (plan M197): whether this computer has
 * had it, opening it for a room, and its installers.
 */
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { programPath, type ProgramSystem } from '#lib/core/sync/call-host.ts';
import { appCan, askApp } from '#lib/ui/own-app.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** What opens the program (`programs/call-host/app/tauri.conf.json`). */
const SCHEME = 'grim-games-host';
const KEY = 'grim-games:call-program:v1';

/** The room this computer was last offered to, and the key its program has there. */
const OFFER_KEY = 'grim-games:call-offer:v1';

let had = $state(readStored(KEY) === true);
// The Downloads page opens in a tab of its own, and a download there counts here at once.
globalThis.addEventListener?.('storage', () => (had = readStored(KEY) === true));

export const programHere = {
	/** This computer has had the program, as far as this browser knows. */
	get had(): boolean {
		return had;
	},
	/** It was downloaded here, or answered from here. */
	got(): void {
		if (!had) writeStored(KEY, true);
		had = true;
	},
	/** It didn't open, so it may be gone from here: Downloads shows again. */
	lost(): void {
		writeStored(KEY, undefined);
		had = false;
	}
};

/** The key the program on this computer has in room `code`: it shows whose computer that is. */
export function offerKey(code: string | undefined): string | undefined {
	const offer = readStored<{ code: string; key: string }>(OFFER_KEY);
	return code !== undefined && offer?.code === code ? offer.key : undefined;
}

export const forgetOffer = () => writeStored(OFFER_KEY, undefined);

/** This page is in our own app, which carries a call itself: nothing to download or open. */
export const appCarries = (): boolean => appCan('carry');

/** Follows a link as if it was pressed, which leaves this page where it is. */
function follow(href: string, download = false): void {
	const link = document.createElement('a');
	link.href = href;
	if (download) link.download = '';
	document.body.append(link);
	link.click();
	link.remove();
}

/**
 * Opens the program on this computer for room `code`, with a new key made with the `own` key this
 * person is there with; whether it could ask. Our own app says whether it reached the room.
 */
export async function openProgram(code: string, own: string): Promise<boolean> {
	const answer = await fetchWithTimeout(`/api/room/${code}/call-host`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${own}` }
	}).catch(() => undefined);
	if (!answer?.ok) return false;
	const { key } = (await answer.json()) as { key: string };
	writeStored(OFFER_KEY, { code, key });
	if (appCarries()) return (await askApp('carry_start', { code, key })) === true;
	follow(`${SCHEME}://call/${code}#${key}`);
	return true;
}

/** Our own app carries no call any more; the room's servers take over one it had. */
export async function stopCarrying(): Promise<void> {
	if (appCarries()) await askApp('carry_stop');
}

/** Downloads the program for `system`; false when our server has none to give. */
export async function downloadProgram(system: ProgramSystem): Promise<boolean> {
	const file = programPath(system);
	// Asked first, as a download that fails says so nowhere but in the browser's own list.
	const there = await fetchWithTimeout(file, { method: 'HEAD' }).catch(() => undefined);
	if (!there?.ok) return false;
	follow(file, true);
	programHere.got();
	return true;
}

/** How big `system`'s installer is, in bytes; undefined when our server can't say. */
export async function programSize(system: ProgramSystem): Promise<number | undefined> {
	const there = await fetchWithTimeout(programPath(system), { method: 'HEAD' }).catch(
		() => undefined
	);
	return (there?.ok && Number(there.headers.get('Content-Length'))) || undefined;
}

/** This computer's system, from its browser. */
export function thisSystem(userAgent = navigator.userAgent): ProgramSystem {
	if (/Windows/.test(userAgent)) return 'windows';
	return /Mac OS X|Macintosh/.test(userAgent) ? 'mac' : 'linux';
}
