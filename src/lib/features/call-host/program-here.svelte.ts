/**
 * The program that carries a room's call on this computer (plan M197), as Change call knows it:
 * whether it is open for the room this device runs, and what the computer can send.
 */
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { programPath, type CallProgram, type ProgramSystem } from '#lib/core/sync/call-host.ts';
import type { ServerMessage } from '#lib/core/sync/room-protocol.ts';
import { appCan, askApp } from '#lib/ui/own-app.ts';
import { ownHostKey } from '#lib/features/room/host-storage.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** What opens the program (`programs/call-host/app/tauri.conf.json`). */
const SCHEME = 'grim-games-host';
const KEY = 'grim-games:call-program:v1';

let program = $state.raw<CallProgram>({ open: false, on: false });
let had = $state(readStored(KEY) === true);

export const programHere = {
	get now(): CallProgram {
		return program;
	},
	/** This computer has had the program, as far as this browser knows: Open rather than Download. */
	get had(): boolean {
		return had;
	},
	/** It was downloaded here, or answered from here. */
	got(): void {
		if (!had) writeStored(KEY, true);
		had = true;
	},
	/** The room's word on it (`call-program`); false for its other messages. */
	receive(message: ServerMessage): boolean {
		if (message.type !== 'call-program') return false;
		const { open, on, up } = message;
		program = { open, on, up };
		if (open) this.got();
		return true;
	}
};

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
 * Opens the program on this computer for room `code`, with a new key; whether it could ask. Our
 * own app says whether it reached the room.
 */
export async function openProgram(code: string): Promise<boolean> {
	const { host } = ownHostKey(code);
	if (!host) return false;
	const answer = await fetchWithTimeout(`/api/room/${code}/call-host`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${host}` }
	}).catch(() => undefined);
	if (!answer?.ok) return false;
	const { key } = (await answer.json()) as { key: string };
	if (appCarries()) return (await askApp('carry_start', { code, key })) === true;
	follow(`${SCHEME}://call/${code}#${key}`);
	return true;
}

/** Brings the open program's window to the front. */
export function showProgram(): void {
	follow(`${SCHEME}://show`);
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
