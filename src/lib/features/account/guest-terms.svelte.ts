/**
 * Someone without an account accepts the Terms and privacy policy before they join a room, once
 * on each device (Trevor picked A, 2026-12-25: "Asked once on each device"). An account accepted
 * them when it was made. A room's own connection waits for the answer (room/player.svelte.ts), so
 * every way in asks: a code, a link, a QR code or a room this device was in before.
 *
 * Only the version and the day are kept, on this device alone. A new `PRIVACY_VERSION` asks again.
 */
import { untrack } from 'svelte';
import { AGES } from '#lib/core/ages.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import { account } from './account.svelte.ts';
import { PRIVACY_VERSION } from '#lib/core/protocol/account/account-protocol.ts';
import { deviceAge } from './device-age.svelte.ts';
import { askPolicies } from './privacy-consent.svelte.ts';

const KEY = 'grim-games:terms-accepted:v1';

function parse(raw: unknown): string | undefined {
	const version = (raw as { version?: unknown } | null)?.version;
	return typeof version === 'string' ? version : undefined;
}

let accepted = readParsed(KEY, parse);
let asking: Promise<boolean> | undefined;

function keep(): void {
	accepted = PRIVACY_VERSION;
	// Private browsing or full storage: it lasts until the page closes.
	writeStored(KEY, { version: PRIVACY_VERSION, at: Date.now() });
}

/** Whether a room may be joined without asking. */
export function termsAccepted(): boolean {
	return accepted === PRIVACY_VERSION || untrack(() => !!account.user);
}

/** They accepted these in their browser or our app, and go on here (room/move). */
export function termsAcceptedBefore(): void {
	if (accepted !== PRIVACY_VERSION) keep();
}

/** True once this person accepted them, asking now if they haven't. */
export function ensureTerms(): Promise<boolean> {
	if (termsAccepted()) return Promise.resolve(true);
	// Two screens of one room ask one question.
	asking ??= ask().finally(() => (asking = undefined));
	return asking;
}

async function ask(): Promise<boolean> {
	await account.checked();
	if (termsAccepted()) return true;
	if (!(await askPolicies('guest'))) return false;
	keep();
	deviceAge.say(AGES.guest);
	return true;
}
