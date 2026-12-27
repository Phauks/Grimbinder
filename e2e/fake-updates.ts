import type { Page } from '@playwright/test';
import { SAVED_GAME_VERSION } from '../src/lib/core/engine/saved-game-version.ts';

export interface FakeWindow {
	swFound: () => void;
	swProgress: (bytes: number, totalBytes: number, from?: 'running') => void;
	swInstalled: () => void;
	swFailed: () => void;
	/** Answers a check that `holds` left open: with a newer build, or none. */
	swAnswer: (newer: boolean) => void;
}

/**
 * A service worker the test drives: `swFound` starts a new build's download, as the browser's
 * check on opening does (`found` starts it before the app is up, `onAsk` when the app asks), `swProgress` moves it on, and
 * `swInstalled` or `swFailed` ends it. `swProgress` from 'running' is a report of the build in charge
 * of the page, which a first install's last ones are. SKIP_WAITING makes the build take over, after which
 * nothing waits. `savedGame` is the saved-game format the new build says it reads.
 */
export async function fakeUpdates(
	page: Page,
	{ found = false, onAsk = false, holds = false, savedGame = SAVED_GAME_VERSION } = {}
) {
	await page.addInitScript(
		({ found, onAsk, holds, savedGame }) => {
			const on: Record<string, ((event: unknown) => void)[]> = {};
			const stateListeners: (() => void)[] = [];
			const foundListeners: (() => void)[] = [];
			const active = { state: 'activated', postMessage() {}, addEventListener() {} };
			const next = {
				state: 'installing',
				postMessage(message: { type?: string }, ports?: MessagePort[]) {
					if (message.type === 'BUILD_INFO') {
						ports?.[0]?.postMessage({ savedGame, notes: null });
						return;
					}
					sessionStorage.setItem('taken-over', '1');
					registration.waiting = null;
					(on.controllerchange ?? []).splice(0).forEach((listener) => listener({}));
				},
				addEventListener: (_: string, listener: () => void) => stateListeners.push(listener),
				removeEventListener() {}
			};
			const done = !!sessionStorage.getItem('taken-over');
			let answer = () => {};
			// `holds`: the check stays unanswered until `swAnswer`, as on a slow connection.
			const held = new Promise<void>((resolve) => (answer = resolve));
			const registration = {
				waiting: null as unknown,
				installing: (found && !done ? next : null) as unknown,
				active,
				addEventListener: (_: string, listener: () => void) => foundListeners.push(listener),
				// `onAsk`: the browser leaves its own check for later, so only asking finds the build.
				update: () => {
					if (onAsk && !done && !registration.installing && !registration.waiting) {
						registration.installing = next;
						foundListeners.forEach((listener) => listener());
					}
					return holds && !done ? held : Promise.resolve();
				}
			};
			Object.defineProperty(navigator, 'serviceWorker', {
				value: {
					controller: active,
					ready: Promise.resolve(registration),
					register: () => Promise.resolve(registration),
					getRegistration: () => Promise.resolve(registration),
					startMessages() {},
					addEventListener: (type: string, listener: (event: unknown) => void) =>
						(on[type] ??= []).push(listener),
					removeEventListener() {}
				}
			});
			const end = (state: string) => {
				next.state = state;
				registration.installing = null;
				if (state === 'installed') registration.waiting = next;
				stateListeners.forEach((listener) => listener());
			};
			Object.assign(window, {
				swAnswer: (newer: boolean) => {
					if (newer) {
						registration.installing = next;
						foundListeners.forEach((listener) => listener());
					}
					answer();
				},
				swFound: () => {
					registration.installing = next;
					foundListeners.forEach((listener) => listener());
				},
				swProgress: (bytes: number, totalBytes: number, from?: 'running') =>
					(on.message ?? []).forEach((listener) =>
						listener({
							data: { type: 'PRECACHE_PROGRESS', done: 1, total: 2, bytes, totalBytes },
							source: from === 'running' ? active : next
						})
					),
				swInstalled: () => end('installed'),
				swFailed: () => end('redundant')
			});
		},
		{ found, onAsk, holds, savedGame }
	);
	const running = await (await page.request.get('/build-notes.json')).json();
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({
			json: {
				commit: 'd'.repeat(40),
				commits: [{ sha: 'd'.repeat(40), subject: 'A newer change' }, ...running.commits]
			}
		})
	);
}
