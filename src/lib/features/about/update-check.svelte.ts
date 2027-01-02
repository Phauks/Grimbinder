/**
 * "Check for updates" in About (Trevor, 2026-10-18): asks the service worker for a newer
 * build now instead of waiting for the half-hourly check. A build it finds waits behind the
 * usual update card (UpdateBanner), so a running game is never interrupted.
 */
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import { buildInfo } from '#lib/build-info.ts';
import { SAVED_GAME_VERSION } from '#lib/core/engine/saved-game-version.ts';
import { loadAt } from '#lib/features/offline/load-at.ts';
import { fetchHistory } from './change-history.ts';
import { changesBetween } from './changelog.ts';
import { askWaitingBuild, type WaitingBuild } from './waiting-build.ts';
import { isPrecacheProgress, percentDone } from './update-progress.ts';
import {
	BUILD_NOTES_PATH,
	changesSince,
	compareUrl,
	parseBuildNotes,
	parseCompare,
	type BuildNotes,
	type Changes
} from './update-notes.ts';

/** When this device last finished a check, so About can say "Checked 18:58". */
const CHECKED_KEY = 'grim-games:update-checked';

/** How long Refresh waits for the new build to take over before loading the page anyway. */
const TAKE_OVER_MS = 5000;

export type UpdateCheck =
	'idle' | 'checking' | 'downloading' | 'current' | 'ready' | 'failed' | 'unsupported';

class UpdateChecker {
	result = $state<UpdateCheck>('idle');
	/** Bumped when a check finds a build, so a card the user put off with Later shows again. */
	found = $state(0);
	/** Milliseconds since 1970 of the last finished check on this device, if any. */
	checkedAt = $state(readCheckedAt());
	/** While downloading: whole percent of the new build stored, once the worker says. */
	percent = $state<number | undefined>();
	/** While downloading: bytes stored and the build's total, when the build published sizes. */
	bytes = $state<{ done: number; total: number } | undefined>();
	/** A newer build is stored and waits for Refresh, found by a check here or by the update card. */
	ready = $state(false);
	/** Refresh was tapped, so the new build taking over reloads the page instead of offering it. */
	refreshing = false;
	/**
	 * What the waiting build changed, shown by the update card and About (Trevor, 2026-10-19:
	 * "proffer the changes there"); null until fetched, or when offline.
	 */
	changes = $state<Changes | null>(null);
	/** The first fetch of `changes` has finished, found or not, so the update card can show. */
	changesSettled = $state(false);
	/** What the waiting build said about itself (waiting-build.ts); undefined until it answers. */
	waiting = $state<WaitingBuild | undefined>();
	/** Update was tapped on a game the waiting build can't open: UpdateBanner asks first. */
	asking = $state(false);
	#loadingChanges: Promise<void> | undefined;

	/**
	 * The waiting build can't open games saved by this one: it reads another saved-game format,
	 * and there are no migrations. A game on screen is then never reloaded onto it without
	 * asking (auto-update.svelte.ts, UpdateBanner).
	 */
	get newFormat(): boolean {
		return this.waiting !== undefined && this.waiting.savedGame !== SAVED_GAME_VERSION;
	}

	/** Asks the waiting build what it is, so `newFormat` is known. */
	async identify(): Promise<WaitingBuild | undefined> {
		const worker = await waitingWorker();
		this.waiting = (worker && (await askWaitingBuild(worker))) ?? undefined;
		return this.waiting;
	}

	/**
	 * Asks the waiting build what it is and what it changed, once per waiting build unless the
	 * last try found no notes.
	 */
	loadChanges(): Promise<void> {
		this.#loadingChanges ??= (async () => {
			const waiting = await this.identify();
			const changes = waiting?.notes ? await changesFrom(waiting.notes) : await fetchChanges();
			this.changes = changes;
			this.changesSettled = true;
			if (!changes) this.#loadingChanges = undefined;
		})();
		return this.#loadingChanges;
	}

	/** Another build started downloading: what is known of the one waiting is asked again. */
	forgetWaiting(): void {
		this.#loadingChanges = undefined;
	}

	/**
	 * A waiting build worth offering: not the running one built again or an older one (an
	 * out-of-order deploy). Such a build is still taken silently at a safe moment
	 * (auto-update.svelte.ts), since the server now serves it.
	 */
	get offered(): boolean {
		return this.ready && !this.changes?.notNewer;
	}

	/** The download of each new build being followed, so a check and the watcher share one. */
	#downloads = new WeakMap<ServiceWorker, Promise<UpdateCheck>>();
	#watching = false;

	async check(): Promise<UpdateCheck> {
		this.result = 'checking';
		this.percent = undefined;
		this.bytes = undefined;
		const found = await findUpdate();
		return this.#finish(typeof found === 'string' ? found : await this.#follow(found));
	}

	/**
	 * Follows the downloads the browser starts by itself (on launch, on return to the app, the
	 * half-hourly check), so About shows one already under way without a tap on Check for
	 * updates (Trevor, 2026-10-19).
	 */
	watch(registration: ServiceWorkerRegistration): void {
		if (this.#watching) return;
		this.#watching = true;
		const container = navigator.serviceWorker;
		// The new worker reports each file it stores (update-progress.ts).
		container.addEventListener('message', (event: MessageEvent) => {
			// The first install has nothing to replace, so it is not an update download. Its last
			// reports can arrive once it is in charge of the page, when the page starts slowly.
			const running = container.controller;
			if (!isPrecacheProgress(event.data) || !running || event.source === running) return;
			this.result = 'downloading';
			this.percent = percentDone(event.data);
			const { bytes, totalBytes } = event.data;
			this.bytes =
				bytes !== undefined && totalBytes ? { done: bytes, total: totalBytes } : undefined;
		});
		container.startMessages?.();
		const follow = () => {
			const next = registration.installing;
			if (next) this.forgetWaiting();
			if (next && container.controller) void this.#follow(next).then((r) => this.#finish(r));
		};
		follow();
		registration.addEventListener('updatefound', follow);
	}

	/** Waits for a new build to be stored, showing Downloading meanwhile. */
	#follow(next: ServiceWorker): Promise<UpdateCheck> {
		const known = this.#downloads.get(next);
		if (known) return known;
		const isUpdate = () => !!navigator.serviceWorker.controller;
		const download = (async (): Promise<UpdateCheck> => {
			if (next.state === 'installing' || next.state === 'parsed') {
				if (isUpdate() && this.result !== 'downloading') this.result = 'downloading';
				const state = await new Promise<ServiceWorkerState>((done) => {
					const onChange = () => {
						if (next.state !== 'installing' && next.state !== 'parsed') {
							next.removeEventListener('statechange', onChange);
							done(next.state);
						}
					};
					next.addEventListener('statechange', onChange);
					onChange();
				});
				if (state === 'redundant') return 'failed';
			}
			return isUpdate() ? 'ready' : 'current';
		})();
		this.#downloads.set(next, download);
		return download;
	}

	#finish(result: UpdateCheck): UpdateCheck {
		this.result = result;
		this.percent = undefined;
		this.bytes = undefined;
		if (result === 'ready') {
			this.found++;
			this.ready = true;
		}
		if (result === 'ready' || result === 'current') {
			this.checkedAt = Date.now();
			writeStoredText(CHECKED_KEY, String(this.checkedAt));
		}
		return result;
	}

	/** Update was tapped, on the update card or in the menu; `gamePage` says a game is on screen. */
	take(gamePage: boolean): void {
		if (gamePage && this.newFormat) this.asking = true;
		else void this.refresh();
	}

	/**
	 * Moves this page onto the waiting build: the update card's Refresh and About's (Trevor,
	 * 2026-10-19: "once update has been loaded from about, also add a refresh button there").
	 */
	async refresh(href?: string): Promise<void> {
		// `href` loads that page instead of this one (an update taken on the way there).
		const load = () => (href ? loadAt(href) : location.reload());
		const container = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
		const registration = await container?.getRegistration?.().catch(() => undefined);
		const waiting = registration?.waiting;
		// Nothing waiting: Refresh in another tab already activated it, so only this page is behind.
		if (!container || !waiting) return load();
		this.refreshing = true;
		let loading = false;
		const loadOnce = () => {
			if (!loading) load();
			loading = true;
		};
		container.addEventListener('controllerchange', loadOnce, { once: true });
		// A build that never takes over (it failed, or was replaced meanwhile) still lets the page
		// load, on whichever build is active.
		setTimeout(loadOnce, TAKE_OVER_MS);
		waiting.postMessage({ type: 'SKIP_WAITING' });
	}
}

function readCheckedAt(): number | undefined {
	const at = Number(readStoredText(CHECKED_KEY));
	return Number.isFinite(at) && at > 0 ? at : undefined;
}

/** The check's result, or the new build it found being stored. */
async function findUpdate(): Promise<UpdateCheck | ServiceWorker> {
	if (!('serviceWorker' in navigator)) return 'unsupported';
	const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
	if (!registration) return 'unsupported';
	// The first install has nothing to replace, so only a page with a controller can update.
	if (registration.waiting) return navigator.serviceWorker.controller ? 'ready' : 'current';
	try {
		await registration.update();
	} catch {
		return 'failed';
	}
	return registration.installing ?? registration.waiting ?? 'current';
}

/**
 * The build waiting to take over, or, once Update in another tab activated it, the one now in
 * charge of this page.
 */
async function waitingWorker(): Promise<ServiceWorker | null> {
	if (!('serviceWorker' in navigator)) return null;
	const registration = await navigator.serviceWorker.getRegistration?.().catch(() => undefined);
	return registration?.waiting ?? navigator.serviceWorker.controller ?? null;
}

/**
 * The commits since the running build, from the newest deployed build's notes, else GitHub.
 * It asks the network, so it answers while a build is still downloading (the update screen),
 * and for a waiting build from before builds kept their own notes.
 */
export async function fetchChanges(): Promise<Changes | null> {
	try {
		// Past every cache: the network has the newest build's notes.
		const response = await fetch(BUILD_NOTES_PATH, { cache: 'no-store' });
		const notes = response.ok ? parseBuildNotes(await response.json()) : null;
		return notes ? await changesFrom(notes) : null;
	} catch {
		return null;
	}
}

/**
 * The commits in a build's notes since the running build. Notes hold 100, so further behind than
 * that it reads the whole history the Changelog shows. GitHub is asked only when that can't
 * say, as it lists no more than 250 commits and stopped short after about a week away
 * (Trevor, 2027-01-02).
 */
async function changesFrom(notes: BuildNotes): Promise<Changes> {
	const running = buildInfo.commit;
	const fromNotes = changesSince(notes, running);
	if (fromNotes.complete) return fromNotes;
	const history = await fetchHistory();
	return (
		(history && changesBetween(history, running, notes.commit)) ??
		(await compareOnGitHub(running, notes.commit)) ??
		fromNotes
	);
}

/** The commits between two builds from GitHub, or null if it can't be reached. */
async function compareOnGitHub(running: string, next: string): Promise<Changes | null> {
	try {
		const response = await fetch(compareUrl(running, next));
		return response.ok ? parseCompare(await response.json()) : null;
	} catch {
		return null;
	}
}

export const updateCheck = new UpdateChecker();
