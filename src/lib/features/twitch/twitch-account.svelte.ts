/**
 * The streamer's Twitch account on this device (plan M227): connecting, what it may do and which of
 * our features use it. Signing in is Twitch's own page and needs no server of ours, so the keys it
 * gives stay on this device and Disconnect deletes them here and at Twitch
 * (https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/, PKCE for public clients).
 */
import { toBase64Url } from '#lib/core/codes/base64url.ts';
import { randomHex } from '#lib/core/codes/random-hex.ts';
import { CHAT_SHOWN, type ChatShown } from '#lib/core/stream/stream-chat.ts';
import { TWITCH_CLIENT_ID } from '#lib/core/twitch/open.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { readParsed, readStored, writeStored } from '#lib/ui/stored.ts';

const ID = 'https://id.twitch.tv/oauth2';
const STORE_KEY = 'grim-games:twitch:v1';
/** Kept from leaving for Twitch until coming back, which may be to another tab. */
const LEFT_KEY = 'grim-games:twitch-sign-in:v1';
/** Twitch asks every app to check its key at the start and each hour after. */
const CHECK_MS = 60 * 60 * 1000;

export interface TwitchChoices {
	/** Chat guesses who is evil. */
	guesses: boolean;
	when: ChatShown;
	/** Viewers predict who wins, with Twitch's channel points. */
	predict: boolean;
	/** Answers !script. */
	script: boolean;
	/** Marks the game's moments in the stream's video. */
	marks: boolean;
	/** Shows the game in the viewer panel on their channel. */
	panel: boolean;
}

interface Kept extends TwitchChoices {
	/** The account's id and name at Twitch. */
	id: string;
	login: string;
	access: string;
	refresh: string;
	scopes: string[];
}

const NO_CHOICES: TwitchChoices = {
	guesses: false,
	when: 'live',
	predict: false,
	script: false,
	marks: false,
	panel: false
};

/** Twitch's names for what the choices need (https://dev.twitch.tv/docs/authentication/scopes/). */
function scopesFor({ guesses, when, predict, script, marks }: TwitchChoices): string[] {
	return [
		'user:read:chat',
		...(script || (guesses && when === 'end') ? ['user:write:chat'] : []),
		...(predict ? ['channel:manage:predictions'] : []),
		...(marks ? ['channel:manage:broadcast'] : [])
	];
}

const text = (raw: unknown): raw is string => typeof raw === 'string' && raw !== '';

function choicesFrom(raw: Partial<Record<keyof TwitchChoices, unknown>>): TwitchChoices {
	return {
		guesses: raw.guesses === true,
		when: CHAT_SHOWN.find((when) => when === raw.when) ?? 'live',
		predict: raw.predict === true,
		script: raw.script === true,
		marks: raw.marks === true,
		panel: raw.panel === true
	};
}

function parseKept(raw: unknown): Kept | undefined {
	const kept = (raw ?? {}) as Partial<Record<keyof Kept, unknown>>;
	const { id, login, access, refresh, scopes } = kept;
	if (!text(id) || !text(login) || !text(access) || !text(refresh)) return undefined;
	if (!Array.isArray(scopes)) return undefined;
	return { id, login, access, refresh, scopes: scopes.filter(text), ...choicesFrom(kept) };
}

async function sha256Url(value: string): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
	return toBase64Url(new Uint8Array(hash));
}

const returnAddress = () => `${location.origin}/extensions/twitch`;

const post = (path: 'token' | 'revoke', body: Record<string, string>) =>
	fetchWithTimeout(`${ID}/${path}`, {
		method: 'POST',
		body: new URLSearchParams({ client_id: TWITCH_CLIENT_ID, ...body })
	});

class TwitchAccount {
	#kept = $state.raw<Kept>();
	#checked = 0;
	#refreshing: Promise<boolean> | undefined;

	constructor() {
		this.#kept = readParsed(STORE_KEY, parseKept);
		// Connected, changed or disconnected in another tab.
		globalThis.window?.addEventListener('storage', (event) => {
			if (event.key === null || event.key.endsWith(STORE_KEY))
				this.#kept = readParsed(STORE_KEY, parseKept);
		});
	}

	/** The account's name at Twitch; none while not connected. */
	get login(): string | undefined {
		return this.#kept?.login;
	}

	/** The channel's id. */
	get id(): string | undefined {
		return this.#kept?.id;
	}

	get choices(): TwitchChoices {
		return this.#kept ?? NO_CHOICES;
	}

	#keep(kept: Kept | undefined): void {
		this.#kept = kept;
		writeStored(STORE_KEY, kept);
	}

	/**
	 * Leaves for Twitch, to connect or to allow what `choices` need: in a tab of its own from a
	 * game (`apart`), which must stay open.
	 */
	async connect(apart = false, choices = { ...NO_CHOICES, guesses: true }): Promise<void> {
		const verifier = randomHex(32);
		const state = randomHex(16);
		writeStored(LEFT_KEY, { verifier, state, choices });
		const ask = new URLSearchParams({
			response_type: 'code',
			client_id: TWITCH_CLIENT_ID,
			redirect_uri: returnAddress(),
			scope: scopesFor(choices).join(' '),
			state,
			code_challenge: await sha256Url(verifier),
			code_challenge_method: 'S256'
		});
		const address = `${ID}/authorize?${ask}`;
		if (!apart || !window.open(address)) location.assign(address);
	}

	/** Back from Twitch with its answer in the address. `false` when nothing was connected. */
	async finish(answer: Pick<URLSearchParams, 'get'>): Promise<boolean> {
		const left = readStored<Record<string, unknown>>(LEFT_KEY);
		writeStored(LEFT_KEY, undefined);
		const code = answer.get('code');
		if (!left || !code) return false;
		const { verifier, state, choices } = left;
		if (!text(state) || answer.get('state') !== state || !text(verifier)) return false;
		const reply = await post('token', {
			code,
			code_verifier: verifier,
			grant_type: 'authorization_code',
			redirect_uri: returnAddress()
		});
		if (!reply.ok) throw new Error(`Twitch: ${reply.status}`);
		const { access_token: access, refresh_token: refresh } = (await reply.json()) as Record<
			string,
			unknown
		>;
		if (!text(access) || !text(refresh)) throw new Error('Twitch: no key');
		const who = await this.#validate(access);
		if (!who) throw new Error('Twitch: key refused');
		this.#keep({ ...who, access, refresh, ...choicesFrom(choices as TwitchChoices) });
		return true;
	}

	/** Changes what the app does there, asking at Twitch first when it needs more than it may. */
	async choose(change: Partial<TwitchChoices>, apart = false): Promise<void> {
		if (!this.#kept) return;
		const next = { ...choicesFrom(this.#kept), ...change };
		const { scopes } = this.#kept;
		const allowed = scopesFor(next).every((scope) => scopes.includes(scope));
		// Turning something off never leaves for Twitch.
		if (!allowed && Object.values(change).some(Boolean)) return this.connect(apart, next);
		this.#keep({ ...this.#kept, ...next });
	}

	/** Forgets the account here, and tells Twitch the key is done with. */
	async disconnect(): Promise<void> {
		const access = this.#kept?.access;
		this.#keep(undefined);
		// Twitch lets an unused key run out by itself, should this not reach it.
		if (access) await post('revoke', { token: access }).catch(() => undefined);
	}

	/** Who `access` is for and what it may do; `undefined` when Twitch no longer takes it. */
	async #validate(access: string): Promise<Pick<Kept, 'id' | 'login' | 'scopes'> | undefined> {
		const reply = await fetchWithTimeout(`${ID}/validate`, {
			headers: { Authorization: `OAuth ${access}` }
		});
		if (reply.status === 401) return undefined;
		if (!reply.ok) throw new Error(`Twitch: ${reply.status}`);
		const { user_id: id, login, scopes } = (await reply.json()) as Record<string, unknown>;
		this.#checked = Date.now();
		return text(id) && text(login)
			? { id, login, scopes: Array.isArray(scopes) ? scopes.filter(text) : [] }
			: undefined;
	}

	/** A new key for the old one. `false`, and disconnected, when Twitch gives none. */
	#refresh(): Promise<boolean> {
		this.#refreshing ??= (async () => {
			const kept = this.#kept;
			if (!kept) return false;
			const reply = await post('token', {
				grant_type: 'refresh_token',
				refresh_token: kept.refresh
			});
			if (reply.status >= 500) throw new Error(`Twitch: ${reply.status}`);
			const got = (reply.ok ? await reply.json() : {}) as Record<string, unknown>;
			const { access_token: access, refresh_token: refresh } = got;
			if (!text(access) || !text(refresh)) {
				this.#keep(undefined);
				return false;
			}
			if (this.#kept) this.#keep({ ...this.#kept, access, refresh });
			return true;
		})().finally(() => (this.#refreshing = undefined));
		return this.#refreshing;
	}

	/** Checks the key when it is due, or `now`: Twitch's rule for every app that keeps one. */
	async check(now = false): Promise<void> {
		if (!this.#kept || (!now && Date.now() - this.#checked < CHECK_MS)) return;
		if (!(await this.#validate(this.#kept.access))) await this.#refresh();
	}

	/** Asks Twitch for something as the streamer, with a new key when the old one has run out. */
	ask(
		method: 'GET' | 'POST' | 'PATCH',
		path: string,
		body?: (id: string) => unknown
	): Promise<Response | undefined> {
		return this.withKey((access, id) =>
			fetchWithTimeout(`https://api.twitch.tv/helix/${path}`, {
				method,
				headers: {
					Authorization: `Bearer ${access}`,
					'Client-Id': TWITCH_CLIENT_ID,
					'Content-Type': 'application/json'
				},
				...(body && { body: JSON.stringify(body(id)) })
			})
		);
	}

	/** Sends something with the streamer's key; nothing is sent while there is none. */
	async withKey(
		request: (access: string, id: string) => Promise<Response>
	): Promise<Response | undefined> {
		await this.check();
		const send = () => this.#kept && request(this.#kept.access, this.#kept.id);
		const reply = await send();
		if (reply?.status !== 401) return reply;
		return (await this.#refresh()) ? send() : undefined;
	}
}

export const twitch = new TwitchAccount();

/** Posts in the streamer's chat, as them. */
export async function sayInChat(message: string): Promise<void> {
	await twitch.ask('POST', 'chat/messages', (id) => ({
		broadcaster_id: id,
		sender_id: id,
		message: message.slice(0, 500)
	}));
}

/** Marks this moment in the stream's video; Twitch takes none while the channel isn't live. */
export async function markMoment(description: string): Promise<void> {
	await twitch.ask('POST', 'streams/markers', (id) => ({
		user_id: id,
		description: description.slice(0, 140)
	}));
}

/** Whether Twitch lets this channel run predictions: partners and affiliates only. */
export async function mayPredict(): Promise<boolean> {
	const reply = await twitch.ask('GET', 'users');
	if (!reply?.ok) throw new Error(`Twitch: ${reply?.status}`);
	const { data } = (await reply.json()) as { data?: { broadcaster_type?: string }[] };
	return !!data?.[0]?.broadcaster_type;
}
