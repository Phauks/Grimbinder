/**
 * Who is signed in on this device. Signing in is optional: everything else in the app works
 * signed out and offline, so a failed check only leaves the state `offline`.
 */
import { givenNow } from '#lib/core/payments/given-plan.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { isPlaceOf } from '#lib/ui/storage-slot.ts';
import { readStored, writeStoredText } from '#lib/ui/stored.ts';
import { AccountApiError, accountApi, callAs } from './account-api.ts';
import { ACCOUNT_CHANNEL } from '#lib/core/protocol/account/account-protocol.ts';
import type { ModeratorState } from '#lib/core/protocol/admin/moderator-protocol.ts';
import type { TeamRole } from '#lib/core/protocol/admin/team-protocol.ts';
import type {
	AccountUser,
	EmailDelivery,
	SecondStep,
	SessionInfo
} from '#lib/core/protocol/account/account-protocol.ts';

export type AccountStatus = 'checking' | 'signed-out' | 'signed-in' | 'offline';

let status = $state<AccountStatus>('checking');
let user = $state.raw<AccountUser | undefined>(undefined);
let delivery = $state<EmailDelivery | undefined>(undefined);
let admin = $state(false);
let role = $state<TeamRole | undefined>(undefined);
let pro = $state(false);
let secondStep = $state<SecondStep | undefined>(undefined);
let moderator = $state<ModeratorState | undefined>(undefined);
let agrees = $state(false);
/** Other accounts signed in on this device. */
let others = $state(0);
/** What this page has stored is this account's (storage-slot.ts). */
let placed = $state(true);
let checking: Promise<void> | undefined;
/** Set while the last answer here was an admin's. It only decides what shows while asking again. */
const ADMIN_HERE = 'grim-games:admin-here';
let adminHere = $state(readStored(ADMIN_HERE) === true);
/** Bumped by every sign-in or sign-out, so an older session check can't undo it. */
let generation = 0;
// Not reactive state: a plain registry of callbacks.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const listeners = new Set<(user: AccountUser | undefined) => void>();

function rememberAdmin(): void {
	if (admin === adminHere) return;
	adminHere = admin;
	writeStoredText(ADMIN_HERE, admin ? 'true' : undefined);
}

function apply(info: SessionInfo): void {
	const before = user?.id;
	user = info.user ?? undefined;
	delivery = info.delivery;
	admin = user !== undefined && info.admin === true;
	role = user && info.role;
	pro = user !== undefined && info.pro === true;
	secondStep = user && info.secondStep;
	moderator = user && info.moderator;
	agrees = user !== undefined && info.agrees === true;
	if (info.others !== undefined) others = info.others;
	// The Features page's frame shares this device's storage but plays a made-up account, which
	// never takes a place here: nothing stored is joined to it, synced or fetched.
	placed = !inSampleFrame() && isPlaceOf(user?.id);
	// Switching: what is stored on this page is still the last account's.
	if (placed) rememberAdmin();
	// The server never hears of the made-up account either.
	if (!inSampleFrame()) callAs(user?.id, () => void account.refresh());
	status = user ? 'signed-in' : 'signed-out';
	if (before !== user?.id) for (const listener of listeners) listener(user);
}

/** The app's other tabs, told when the account in use changes here. */
const tabs =
	typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(ACCOUNT_CHANNEL);
tabs?.addEventListener('message', () => void account.refresh());

/** After this tab changed who is in use. */
function changed(info: SessionInfo): void {
	generation++;
	apply(info);
	tabs?.postMessage('changed');
}

export const account = {
	get status(): AccountStatus {
		return status;
	},
	get user(): AccountUser | undefined {
		return user;
	},
	/** Whether the signed-in account is an admin (it can open the reports inbox). */
	get admin(): boolean {
		return admin;
	},
	/** The account's role on the team; undefined off it. */
	get role(): TeamRole | undefined {
		return role;
	},
	/** Whether the last answer on this device was an admin's, before this visit's arrives. */
	get adminHere(): boolean {
		return adminHere;
	},
	/** Whether the signed-in account has Pro. */
	get pro(): boolean {
		return pro;
	},
	/** On a moderator's account, what is left to do before reading reports; else undefined. */
	get moderator(): ModeratorState | undefined {
		return moderator;
	},
	/** Whether an admin or a moderator has yet to say they are 18 or over and agree to the rules. */
	get mustAgree(): boolean {
		return agrees || moderator === 'agree';
	},
	/** Whether a moderator, or an admin chosen in the app, has a step left before any report. */
	get waits(): boolean {
		return agrees || moderator === 'agree' || moderator === 'step';
	},
	/** Whether it is an admin's, also before this device passed the second step. */
	get adminAccount(): boolean {
		return admin || (secondStep !== undefined && moderator === undefined);
	},
	/** What an admin's or a moderator's account has left to do on this device; undefined for others. */
	get secondStep(): SecondStep | undefined {
		return secondStep;
	},
	/** How many other accounts are signed in on this device. */
	get others(): number {
		return others;
	},
	set others(count: number) {
		others = count;
	},
	/**
	 * Whether what this page has stored is the account's own. False from switching until the page
	 * reloads, which waits for a game on it to be left; until then nothing is synced.
	 */
	get placed(): boolean {
		return placed;
	},
	/** How sign-in codes are delivered here; undefined until the first check. */
	get delivery(): EmailDelivery | undefined {
		return delivery;
	},
	/** Asks the server who is signed in. Safe to call repeatedly. */
	refresh(): Promise<void> {
		const started = generation;
		checking ??= accountApi
			.session()
			.then((info) => {
				if (started === generation) apply(info);
			})
			.catch((e) => {
				if (!(e instanceof AccountApiError) || e.status !== 0) {
					reportError(e, { area: 'account', notify: false });
				}
				status = user ? 'signed-in' : 'offline';
			})
			.finally(() => (checking = undefined));
		return checking;
	},
	/**
	 * Waits for the page load's first check, so a quick tap never takes someone who is signed in
	 * for someone who isn't.
	 */
	async checked(): Promise<void> {
		if (status === 'checking') await account.refresh();
	},
	/** After a successful code or link. */
	signedIn(info: SessionInfo): void {
		// The one in use until now waits beside it.
		changed({ ...info, others: others + (user && user.id !== info.user?.id ? 1 : 0) });
	},
	/** Who is in use after this device's accounts changed here (device-accounts.ts). */
	changed,
	/** After the user's email or username changed: the same account, new details. */
	updated(next: AccountUser): void {
		if (user?.id === next.id) user = next;
	},
	/** After its plan changed, or was asked for again. */
	planIs(paid: boolean): void {
		pro = user !== undefined && (paid || givenNow(user.given, Date.now()));
	},
	/** Runs `listener` whenever the signed-in user changes. Returns an unsubscribe function. */
	onChange(listener: (user: AccountUser | undefined) => void): () => void {
		listeners.add(listener);
		return () => listeners.delete(listener);
	}
};
