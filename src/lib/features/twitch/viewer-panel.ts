/**
 * Sends the streamed game to the viewer panel on the streamer's channel (plan M227), from the
 * streamer's own device: at once to everyone watching, and as what Twitch keeps for whoever opens the
 * panel later (https://dev.twitch.tv/docs/extensions/building/configuration/).
 */
import { TWITCH_PANEL_ID } from '#lib/core/twitch/open.ts';
import { packPanel, type PanelGame } from '#lib/core/twitch/panel.ts';
import { PANEL_KEY_API, type PanelKey } from '#lib/core/twitch/panel-key.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { twitch } from './twitch-account.svelte.ts';

/** Twitch takes 100 messages a minute and 20 changes of what it keeps, for each channel. */
const SAY_MS = 1000;
const KEEP_MS = 5000;
/** After Twitch or the connection failed; what it refuses is not sent again until the game changes. */
const AGAIN_MS = 20_000;
/** A new key is asked for this long before the last one runs out. */
const EARLY_MS = 5 * 60 * 1000;
/** The version of what is kept, which the panel must read. */
const KEPT_VERSION = '1';

/** One of the two ways to Twitch: only the newest game is sent, and no oftener than it allows. */
class Way {
	#waiting?: string;
	#timer?: ReturnType<typeof setTimeout>;
	#free = 0;
	readonly #every: number;
	readonly #send: (text: string) => Promise<boolean>;

	constructor(every: number, send: (text: string) => Promise<boolean>) {
		this.#every = every;
		this.#send = send;
	}

	give(text: string): void {
		this.#waiting = text;
		this.#wait();
	}

	#wait(): void {
		this.#timer ??= setTimeout(() => void this.#go(), Math.max(0, this.#free - Date.now()));
	}

	async #go(): Promise<void> {
		const text = this.#waiting;
		this.#waiting = undefined;
		this.#free = Date.now() + this.#every;
		if (text !== undefined && !(await this.#send(text))) {
			this.#waiting ??= text;
			this.#free = Date.now() + AGAIN_MS;
		}
		this.#timer = undefined;
		if (this.#waiting !== undefined) this.#wait();
	}

	stop(): void {
		clearTimeout(this.#timer);
		this.#timer = undefined;
		this.#waiting = undefined;
	}
}

export class ViewerPanel {
	#key?: PanelKey;
	#asking?: Promise<string | undefined>;
	#last = '';
	readonly #said = new Way(SAY_MS, (message) =>
		this.#send('POST', 'pubsub', (id) => ({
			target: ['broadcast'],
			broadcaster_id: id,
			message
		}))
	);
	readonly #kept = new Way(KEEP_MS, (content) =>
		this.#send('PUT', 'configurations', (id) => ({
			extension_id: TWITCH_PANEL_ID,
			segment: 'broadcaster',
			broadcaster_id: id,
			version: KEPT_VERSION,
			content
		}))
	);

	/** Shows the game as it is now; `undefined` once it is over. */
	async show(game: Omit<PanelGame, 'at'> | undefined): Promise<void> {
		const same = JSON.stringify(game ?? null);
		if (same === this.#last) return;
		this.#last = same;
		const text = await packPanel(
			game ? { ...game, at: Date.now() } : { at: 0, seats: [], votes: [] }
		);
		// A newer one came while this was packed.
		if (this.#last !== same) return;
		this.#said.give(text);
		this.#kept.give(text);
	}

	stop(): void {
		this.#said.stop();
		this.#kept.stop();
	}

	/** One key for both ways. */
	#keyNow(): Promise<string | undefined> {
		if (this.#key && this.#key.until - Date.now() > EARLY_MS) return Promise.resolve(this.#key.key);
		return (this.#asking ??= this.#askKey().finally(() => (this.#asking = undefined)));
	}

	async #askKey(): Promise<string | undefined> {
		const reply = await twitch.withKey((access) =>
			fetchWithTimeout(PANEL_KEY_API, {
				method: 'POST',
				headers: { Authorization: `OAuth ${access}` }
			})
		);
		if (!reply?.ok) {
			if (reply && reply.status >= 500) throw new Error(`Panel key: ${reply.status}`);
			return undefined;
		}
		this.#key = (await reply.json()) as PanelKey;
		return this.#key.key;
	}

	/** `false` when it should be tried again. */
	async #send(
		method: 'POST' | 'PUT',
		path: string,
		body: (id: string) => unknown
	): Promise<boolean> {
		try {
			const { id } = twitch;
			const key = id && (await this.#keyNow());
			if (!key) return true;
			const reply = await fetchWithTimeout(`https://api.twitch.tv/helix/extensions/${path}`, {
				method,
				headers: {
					Authorization: `Bearer ${key}`,
					'Client-Id': TWITCH_PANEL_ID,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(body(id))
			});
			if (reply.status === 401) this.#key = undefined;
			// Another change at the same time, too many of them, or Twitch itself.
			return !(reply.status === 409 || reply.status === 429 || reply.status >= 500);
		} catch (error) {
			console.warn('twitch', error);
			return false;
		}
	}
}
