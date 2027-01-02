/** Runs a table's scripts in the sealed frame (script-box.ts), and talks only to the page. */
import {
	ScriptRunner,
	type ScriptInput,
	type ScriptOutput
} from '#lib/core/tabletop-simulator/scripts/runner.ts';
import type { KeptScreens } from '#lib/core/tabletop-simulator/scripts/screens.ts';
import type { ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';

/** What the page says first, then what the room and its people do. */
export type ToScripts =
	| { type: 'start'; source: ScriptSource; saved?: Record<string, string>; screens?: KeptScreens }
	/** Asks whether it still runs; answered with `alive`. */
	| { type: 'ping' }
	| ScriptInput;
export type FromScripts =
	| ScriptOutput
	| { type: 'alive' }
	/** Said first, once: whether this browser seals the frame, without which nothing runs in it. */
	| { type: 'sealed'; sealed: boolean };

const TICK_MS = 50;

/**
 * Whether the frame's policy and its lack of an origin hold in this browser: nothing loads, not
 * even from here, and nothing the app keeps is there to open. Needs no internet to find out.
 */
async function isSealed(): Promise<boolean> {
	const done = (asked: IDBOpenDBRequest) =>
		new Promise((resolve, fail) => {
			asked.onsuccess = resolve;
			asked.onerror = fail;
		});
	const reaches = [
		// eslint-disable-next-line no-restricted-syntax -- it is to fail, and answers at once
		() => fetch(URL.createObjectURL(new Blob(['open']))),
		// Asks for a database that never was, so where there is no seal it leaves nothing behind.
		() => done(indexedDB.deleteDatabase('sealed')),
		() => caches.keys()
	];
	const tried = await Promise.all(
		reaches.map(async (reach) => {
			try {
				await reach();
				return true;
			} catch {
				return false;
			}
		})
	);
	return !tried.includes(true);
}

addEventListener(
	'message',
	async ({ ports: [page] }: MessageEvent) => {
		const sealed = await isSealed();
		page.postMessage({ type: 'sealed', sealed } satisfies FromScripts);
		if (!sealed) return;
		let runner: ScriptRunner | undefined;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const send = (output: FromScripts) => page.postMessage(output);
		const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
		const next = () => {
			clearTimeout(timer);
			if (!runner?.waits) return;
			timer = setTimeout(() => {
				runner!.receive({ type: 'tick' });
				next();
			}, TICK_MS);
		};
		page.onmessage = ({ data }: MessageEvent<ToScripts>) => {
			if (data.type === 'ping') return send({ type: 'alive' });
			if (data.type === 'start') {
				const { source, saved, screens } = data;
				const id = () => `s${crypto.getRandomValues(new Uint32Array(4)).join('')}`.slice(0, 40);
				runner = new ScriptRunner({
					source,
					saved,
					screens,
					send,
					now: () => performance.now(),
					time: () => Date.now(),
					id,
					random: chance
				});
				return;
			}
			runner?.receive(data);
			next();
		};
	},
	{ once: true }
);
