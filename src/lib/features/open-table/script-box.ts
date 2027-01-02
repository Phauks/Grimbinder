/**
 * The sealed place an imported table's scripts run in (Trevor, 2026-12-25: they run "sealed off
 * on the host's device"): a hidden frame (ui/sealed-frame.ts), and in it a worker that can be
 * ended at any moment. All it can do is send messages to the page, which passes on only what a
 * script may do (table-scripts.svelte.ts). The worker tries the seal too (storage, the network),
 * so a browser that doesn't keep it runs none.
 */
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { openSealedFrame } from '#lib/ui/sealed-frame.ts';
import workerUrl from './script-worker.ts?worker&url';
import type { FromScripts, ToScripts } from './script-worker.ts';

export interface ScriptBox {
	send(message: ToScripts): void;
	/** Ends whatever runs in it, even a script that never stops. */
	close(): void;
}

/** How long the worker may take to start. */
const LOAD_MS = 15_000;

export async function openScriptBox(hears: (message: FromScripts) => void): Promise<ScriptBox> {
	const answer = await fetchWithTimeout(workerUrl);
	if (!answer.ok) throw new Error(`The script engine didn't load (${answer.status})`);
	const { port, close } = await openSealedFrame({
		title: 'Table scripts',
		start: '/script-sandbox.js',
		policy: '; worker-src blob:',
		engine: await answer.text()
	});
	try {
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(
				() => reject(new Error("The scripts' worker didn't start")),
				LOAD_MS
			);
			port.onmessage = ({ data }: MessageEvent<FromScripts>) => {
				clearTimeout(timer);
				if (data.type === 'sealed' && data.sealed) resolve();
				else reject(new Error("This browser doesn't seal the scripts' worker"));
			};
		});
	} catch (error) {
		close();
		throw error;
	}
	port.onmessage = ({ data }: MessageEvent<FromScripts>) => hears(data);
	return { send: (message) => port.postMessage(message), close };
}
