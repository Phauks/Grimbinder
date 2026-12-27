/**
 * What carries a room's call on this computer (plan M197): our own app (plan M205), or the program
 * people had before the app did it, which is no longer offered (Trevor, 2026-12-27: "I only want
 * one download"). No browser can tell what is installed, so this one remembers what it downloaded.
 */
import { APP_SCHEME } from '#lib/core/protocol/app-files.ts';
import { appDownloaded, appKept, appLost } from '#lib/ui/app-here.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { follow } from '#lib/ui/installer.ts';
import { appCan, askApp } from '#lib/ui/own-app.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** What opens the program. */
const PROGRAM_SCHEME = 'grim-games-host';
const PROGRAM_KEY = 'grim-games:call-program:v1';

/** The room this computer was last offered to, and the key it has there. */
const OFFER_KEY = 'grim-games:call-offer:v1';

const read = () => ({ app: appKept(), program: readStored(PROGRAM_KEY) === true });
let had = $state.raw(read());
// The Downloads page opens in a tab of its own, and a download there counts here at once.
globalThis.addEventListener?.('storage', () => (had = read()));

/** What the last offer opened. */
let tried: 'app' | 'program' | undefined;

function keep(one: 'app' | 'program', on: boolean): void {
	if (one === 'program') writeStored(PROGRAM_KEY, on || undefined);
	else if (on) appDownloaded();
	else appLost();
	had = read();
}

export const programHere = {
	/** It only has the program that our own app replaces. */
	get old(): boolean {
		return had.program && !had.app;
	},
	/** This computer has something to carry a call with, as far as this browser knows. */
	get had(): boolean {
		return had.app || had.program;
	},
	/** It answered, after it was given up on perhaps. */
	got(): void {
		if (tried && !had[tried]) keep(tried, true);
	},
	/** It didn't open, so it may be gone from here. */
	lost(): void {
		if (tried) keep(tried, false);
	}
};

/** The key this computer has in room `code`: it shows whose computer that is. */
export function offerKey(code: string | undefined): string | undefined {
	const offer = readStored<{ code: string; key: string }>(OFFER_KEY);
	return code !== undefined && offer?.code === code ? offer.key : undefined;
}

export const forgetOffer = () => writeStored(OFFER_KEY, undefined);

/** This page is in our own app, which carries a call itself: nothing to download or open. */
export const appCarries = (): boolean => appCan('carry');

/**
 * Asks for the call of room `code` to run on this computer, with a new key made with the `own` key
 * this person is there with; whether it could ask. In our own app: whether it reached the room.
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
	tried = had.app ? 'app' : 'program';
	follow(`${tried === 'app' ? APP_SCHEME : PROGRAM_SCHEME}://call/${code}#${key}`);
	return true;
}

/** Our own app carries no call any more; the room's servers take over one it had. */
export async function stopCarrying(): Promise<void> {
	if (appCarries()) await askApp('carry_stop');
}
