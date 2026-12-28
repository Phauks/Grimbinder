/**
 * Whether the site is closed for maintenance, or soon will be (core/maintenance/maintenance.ts).
 * This device hears of it on any answer of the server's and, in an online game, from the room.
 * The screen over the app (`MaintenanceScreen`) and the card in the corner (`MaintenanceCard`)
 * both read it here.
 */
import { SvelteSet } from 'svelte/reactivity';
import { untrack } from 'svelte';
import {
	MAINTENANCE_HEADER,
	readMaintenance,
	TELL_APP_MS,
	TELL_GAME_MS,
	tellsMaintenance,
	type Maintenance,
	type MaintenancePlan
} from '#lib/core/maintenance/maintenance.ts';
import { fetchWithTimeout, watchAnswers } from '#lib/ui/fetch.ts';

/** How often a device asks whether the site is back. */
const ASK_EVERY_MS = 60_000;
/** Coming back to the app asks again when it last heard longer ago than this. */
const FRESH_MS = 5 * 60_000;
/** After an admin's own change, the rest of the network can answer as it was for this long. */
const SETTLE_MS = 90_000;
/** Which maintenance this tab has seen the messages of. */
const SEEN_KEY = 'grim-games:maintenance-seen';

let plan = $state.raw<MaintenancePlan>();
let on = $state(false);
/** It starts soon enough to tell people using the app, or those in online games too. */
let near = $state<'app' | 'game'>();
let seen = $state.raw<readonly string[]>(readSeen());
/** The rooms this device is in. */
const rooms = new SvelteSet<object>();
/** It was closed when this page first heard: what the page loads at the start was refused. */
let closedAtStart: boolean | undefined;
/** How many answers told, closed or not. */
let answers = 0;
let heardAt = 0;
let settledUntil = 0;
let starting: ReturnType<typeof setTimeout> | undefined;
let asking: ReturnType<typeof setInterval> | undefined;

function readSeen(): readonly string[] {
	try {
		return (sessionStorage.getItem(SEEN_KEY) ?? '').split(' ').filter(Boolean);
	} catch {
		return [];
	}
}

function begin(): void {
	on = true;
	asking ??= setInterval(() => {
		if (document.visibilityState === 'visible') void maintenance.ask();
	}, ASK_EVERY_MS);
}

/** The longest a timer can wait, about 24 days. */
const LONGEST_WAIT_MS = 2 ** 31 - 1;

/** Waits for the start, `at` by this device's clock, and for the times to tell people before it. */
function wait(at: number): void {
	const left = at - Date.now();
	if (left <= 0) return begin();
	near = left <= TELL_GAME_MS ? 'game' : left <= TELL_APP_MS ? 'app' : undefined;
	const next = [TELL_APP_MS, TELL_GAME_MS, 0].find((each) => each < left) ?? 0;
	starting = setTimeout(() => wait(at), Math.min(left - next, LONGEST_WAIT_MS));
}

function hear(told: Maintenance | null | undefined): void {
	clearTimeout(starting);
	if (!told) {
		plan = undefined;
		on = false;
		clearInterval(asking);
		asking = undefined;
		return;
	}
	const { startsIn, ...rest } = told;
	// The same plan comes with every answer, and nothing reading it should start again.
	if (JSON.stringify(rest) !== JSON.stringify(plan)) plan = rest;
	if (startsIn === 0) return begin();
	on = false;
	wait(Date.now() + startsIn);
}

watchAnswers((answer) => {
	if (!answer.url || !tellsMaintenance(answer.headers)) return false;
	const { origin, pathname } = new URL(answer.url);
	if (origin !== location.origin || !pathname.startsWith('/api/')) return false;
	const told = readMaintenance(answer.headers.get(MAINTENANCE_HEADER));
	answers++;
	heardAt = Date.now();
	closedAtStart ??= told?.startsIn === 0;
	if (heardAt > settledUntil) hear(told);
	return answer.status === 503 && !!told;
});

if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && Date.now() - heardAt > (on ? 0 : FRESH_MS))
			void maintenance.ask();
	});
}

export const maintenance = {
	/** What is planned or on; undefined most days. */
	get plan(): MaintenancePlan | undefined {
		return plan;
	},
	/** The site is closed now. */
	get on(): boolean {
		return on;
	},
	/** People here should know of it: it is on, or starts soon. Days ahead, only its admins see it. */
	get tells(): boolean {
		return on || near === 'game' || (near === 'app' && !maintenance.playing);
	},
	get closedAtStart(): boolean {
		return closedAtStart === true;
	},
	/** This device is in an online game. */
	get playing(): boolean {
		return rooms.size > 0;
	},
	/** What the room, or an admin's own change, says. */
	hear,
	/** After an admin's change, whose answer says how it is now. */
	changed(told: Maintenance | undefined): void {
		settledUntil = Date.now() + SETTLE_MS;
		hear(told);
	},
	/** Asks the server, and says whether it answered; without an answer, all stays as it was. */
	async ask(): Promise<boolean> {
		const before = answers;
		await fetchWithTimeout('/api/health').catch(() => undefined);
		return answers > before;
	},
	inRoom(socket: object, here: boolean): void {
		untrack(() => (here ? rooms.add(socket) : rooms.delete(socket)));
	},
	/** Whether this tab was shown `what` about the plan there is, and pressed on. */
	hasSeen: (what: string): boolean => seen.includes(`${what}:${plan?.startsAt}`),
	see(what: string): void {
		seen = [...seen, `${what}:${plan?.startsAt}`];
		try {
			sessionStorage.setItem(SEEN_KEY, seen.join(' '));
		} catch {
			// Storage blocked: seen until the page reloads.
		}
	}
};
