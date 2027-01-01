/**
 * Sends the streamed game to the viewer panel on the streamer's channel (plan M227), from the
 * streamer's own device: at once to everyone watching, and as what Twitch keeps for whoever opens the
 * panel later (https://dev.twitch.tv/docs/extensions/building/configuration/). Both are emptied when
 * the stream ends, the streamer disconnects or the page closes.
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
const NO_GAME: PanelGame = { at: 0, seats: [], votes: [] };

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

/** Whose key it is too, so their panel can still be emptied once they have disconnected. */
interface ChannelKey extends PanelKey {
	channel: string;
}
type Sent = [method: 'POST' | 'PUT', path: string, body: (channel: string) => unknown];

export class ViewerPanel {
	#key?: ChannelKey;
	#asking?: Promise<void>;
	#last = '';
	#game?: Omit<PanelGame, 'at'>;
	/** The newest to send; one still being packed when another comes is dropped. */
	#turn = 0;
	/** What empties the panel, ready for a page that is closing and can't wait. */
	#empty?: string;
	/** Twitch may still keep a game. */
	#full = false;
	readonly #said = new Way(SAY_MS, (message) => this.#send(...this.#live(message)));
	readonly #kept = new Way(KEEP_MS, (content) => this.#send(...this.#later(content)));

	/** To everyone watching now. */
	#live = (message: string): Sent => [
		'POST',
		'pubsub',
		(id) => ({ target: ['broadcast'], broadcaster_id: id, message })
	];
	/** What Twitch keeps for whoever opens the panel later. */
	#later = (content: string): Sent => [
		'PUT',
		'configurations',
		(id) => ({
			extension_id: TWITCH_PANEL_ID,
			segment: 'broadcaster',
			broadcaster_id: id,
			version: KEPT_VERSION,
			content
		})
	];

	/** Shows the game as it is now; `undefined` once it is over. */
	async show(game: Omit<PanelGame, 'at'> | undefined): Promise<void> {
		const same = JSON.stringify(game ?? null);
		if (same === this.#last) return;
		this.#last = same;
		this.#game = game;
		await this.#give();
	}

	/** Says the game goes on, unchanged: the panel hides one it hasn't heard of for a while. */
	async renew(): Promise<void> {
		if (this.#game) await this.#give();
	}

	async #give(): Promise<void> {
		const turn = ++this.#turn;
		this.#empty ??= await packPanel(NO_GAME);
		const text = this.#game ? await packPanel({ ...this.#game, at: Date.now() }) : this.#empty;
		if (turn !== this.#turn) return;
		this.#full ||= !!this.#game;
		this.#said.give(text);
		this.#kept.give(text);
	}

	/** The page is closing: the panel is emptied by requests that outlive it. */
	leave(): void {
		this.stop();
		this.#turn++;
		this.#last = '';
		this.#game = undefined;
		const [key, empty] = [this.#held(), this.#empty];
		if (!this.#full || !key || !empty) return;
		for (const sent of [this.#live(empty), this.#later(empty)])
			this.#ask(key, sent, true).catch(() => undefined);
	}

	stop(): void {
		this.#said.stop();
		this.#kept.stop();
	}

	/** The key, while it is good: to its end once disconnected, as there won't be another. */
	#held(): ChannelKey | undefined {
		const { id } = twitch;
		const key = this.#key;
		if (!key || (id && id !== key.channel)) return undefined;
		return key.until - Date.now() > (id ? EARLY_MS : 0) ? key : undefined;
	}

	/** One key for both ways. */
	async #keyNow(): Promise<ChannelKey | undefined> {
		if (!this.#held())
			await (this.#asking ??= this.#askKey().finally(() => (this.#asking = undefined)));
		return this.#held();
	}

	async #askKey(): Promise<void> {
		const channel = twitch.id;
		const reply = await twitch.withKey((access) =>
			fetchWithTimeout(PANEL_KEY_API, {
				method: 'POST',
				headers: { Authorization: `OAuth ${access}` }
			})
		);
		if (reply && reply.status >= 500) throw new Error(`Panel key: ${reply.status}`);
		if (!channel || !reply?.ok) return;
		this.#key = { ...((await reply.json()) as PanelKey), channel };
	}

	#ask(
		{ key, channel }: ChannelKey,
		[method, path, body]: Sent,
		keepalive = false
	): Promise<Response> {
		return fetchWithTimeout(`https://api.twitch.tv/helix/extensions/${path}`, {
			method,
			keepalive,
			headers: {
				Authorization: `Bearer ${key}`,
				'Client-Id': TWITCH_PANEL_ID,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(body(channel))
		});
	}

	/** `false` when it should be tried again. */
	async #send(...sent: Sent): Promise<boolean> {
		try {
			const key = await this.#keyNow();
			if (!key) return true;
			const reply = await this.#ask(key, sent);
			if (reply.status === 401) this.#key = undefined;
			// Another change at the same time, too many of them, or Twitch itself.
			return !(reply.status === 409 || reply.status === 429 || reply.status >= 500);
		} catch (error) {
			console.warn('twitch', error);
			return false;
		}
	}
}
