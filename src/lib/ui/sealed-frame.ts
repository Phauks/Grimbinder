/**
 * A hidden frame for code or files the app doesn't trust: it has no origin of its own, so nothing
 * the app keeps on this device is there to be read, and its policy lets it load and send nothing.
 * All it can do is send messages to the page. It tries the seal itself first (the page around it,
 * storage), so a browser that doesn't keep it opens none.
 *
 * `start` is a file of ours in `static/`. It says `script-sandbox` once the seal held, then takes
 * one message: `engine`, with its end of the channel. The service worker never answers a frame with
 * no origin, so none opens offline.
 */
export interface SealedFrame {
	port: MessagePort;
	/** Ends whatever runs in it. */
	close(): void;
}

/** How long the frame may take to load. */
const LOAD_MS = 15_000;

export async function openSealedFrame({
	title,
	start,
	policy,
	engine
}: {
	title: string;
	start: string;
	/** What it may do besides run `start` and blobs of its own. */
	policy: string;
	engine: unknown;
}): Promise<SealedFrame> {
	if (!navigator.onLine) throw new TypeError(`${title}: no frame opens offline`);
	const frame = document.createElement('iframe');
	frame.setAttribute('sandbox', 'allow-scripts');
	frame.hidden = true;
	frame.title = title;
	const file = new URL(start, location.href).href;
	const all = `default-src 'none'; script-src ${file} blob:${policy}`;
	frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${all}"><body><script src="${file}"></script>`;
	const { port1: port, port2: inside } = new MessageChannel();
	const close = () => {
		port.close();
		frame.remove();
	};
	try {
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(() => {
				removeEventListener('message', ready);
				reject(new Error(`${title}: the frame didn't load`));
			}, LOAD_MS);
			function ready({ source, data }: MessageEvent) {
				if (source !== frame.contentWindow) return;
				clearTimeout(timer);
				removeEventListener('message', ready);
				if (data !== 'script-sandbox') return reject(new Error(`${title}: not sealed here`));
				// It has no origin to name here; the frame is the one this page just made.
				frame.contentWindow!.postMessage(engine, '*', [inside]);
				resolve();
			}
			addEventListener('message', ready);
			document.body.append(frame);
		});
	} catch (error) {
		close();
		throw error;
	}
	return { port, close };
}
