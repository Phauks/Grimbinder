/**
 * The sealed place an imported table's scripts run in (Trevor, 2026-12-25: they run "sealed off
 * on the host's device"): a hidden frame with no origin of its own, so nothing the app keeps on
 * this device is there to be read, whose policy lets it load and send nothing, and in it a worker
 * that can be ended at any moment. All it can do is send messages to the page, which passes on
 * only what a script may do (table-scripts.svelte.ts). The frame and the worker each try the seal
 * first (the page around them, storage, the network), so a browser that doesn't keep it runs none.
 */
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import workerUrl from './script-worker.ts?worker&url';
import type { FromScripts, ToScripts } from './script-worker.ts';

export interface ScriptBox {
	send(message: ToScripts): void;
	/** Ends whatever runs in it, even a script that never stops. */
	close(): void;
}

/** How long the frame may take to load. */
const LOAD_MS = 15_000;
const UNSEALED = "This browser doesn't seal the scripts' frame";

export async function openScriptBox(hears: (message: FromScripts) => void): Promise<ScriptBox> {
	const answer = await fetchWithTimeout(workerUrl);
	if (!answer.ok) throw new Error(`The script engine didn't load (${answer.status})`);
	const engine = await answer.text();
	const frame = document.createElement('iframe');
	frame.setAttribute('sandbox', 'allow-scripts');
	frame.hidden = true;
	frame.title = 'Table scripts';
	const start = new URL('/script-sandbox.js', location.href).href;
	const policy = `default-src 'none'; script-src ${start} blob:; worker-src blob:`;
	frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${policy}"><script src="${start}"></script>`;
	const { port1: page, port2: inside } = new MessageChannel();
	try {
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(() => {
				removeEventListener('message', ready);
				reject(new Error("The scripts' frame didn't load"));
			}, LOAD_MS);
			function ready({ source, data }: MessageEvent) {
				if (source !== frame.contentWindow) return;
				clearTimeout(timer);
				removeEventListener('message', ready);
				if (data !== 'script-sandbox') return reject(new Error(UNSEALED));
				// It has no origin to name here; the frame is the one this page just made.
				frame.contentWindow!.postMessage(engine, '*', [inside]);
				resolve();
			}
			addEventListener('message', ready);
			document.body.append(frame);
		});
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(
				() => reject(new Error("The scripts' worker didn't start")),
				LOAD_MS
			);
			page.onmessage = ({ data }: MessageEvent<FromScripts>) => {
				clearTimeout(timer);
				if (data.type === 'sealed' && data.sealed) resolve();
				else reject(new Error(UNSEALED));
			};
		});
	} catch (error) {
		page.close();
		frame.remove();
		throw error;
	}
	page.onmessage = ({ data }: MessageEvent<FromScripts>) => hears(data);
	return {
		send: (message) => page.postMessage(message),
		close() {
			page.close();
			frame.remove();
		}
	};
}
