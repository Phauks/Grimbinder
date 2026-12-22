/**
 * Cloudflare Realtime SFU and TURN, called from the Worker only, which holds the app secret
 * (developers.cloudflare.com/realtime/sfu/api/). Spike for online play (room-voice.ts).
 */

import type { VoiceBudgetEnv } from './voice-budget.ts';

export interface RealtimeEnv extends VoiceBudgetEnv {
	/** The Realtime SFU app's id; voice is off when it or the secret is missing. */
	REALTIME_APP_ID?: string;
	REALTIME_APP_SECRET?: string;
	/** A TURN key, for phones whose networks block direct connections; STUN only without it. */
	TURN_KEY_ID?: string;
	TURN_KEY_SECRET?: string;
}

const BASE = 'https://rtc.live.cloudflare.com/v1';

interface SessionDescription {
	type: 'offer' | 'answer';
	sdp: string;
}

/** One track's result in a `tracks/new` or `tracks/close` answer. */
export interface SfuTrackResult {
	mid?: string;
	trackName?: string;
	sessionId?: string;
	errorCode?: string;
	errorDescription?: string;
}

/** What a close request did: the ones that stopped, and the ones that may still be sending. */
export interface CloseResult {
	closed: string[];
	failed: string[];
}

interface TracksResponse {
	sessionDescription?: SessionDescription;
	requiresImmediateRenegotiation?: boolean;
	tracks?: SfuTrackResult[];
	errorCode?: string;
	errorDescription?: string;
}

export class SfuError extends Error {
	/** The SFU's HTTP status, when it answered. */
	readonly status: number | undefined;

	constructor(message: string, status?: number) {
		super(message);
		this.status = status;
	}
}

/**
 * The global fetch, called as a plain function: workerd throws "Illegal invocation" when
 * fetch is kept on an object and called as its method.
 */
const globalFetch: typeof fetch = (input, init) => fetch(input, init);

export class Sfu {
	readonly #app: string;
	readonly #secret: string;
	readonly #fetch: typeof fetch;

	constructor(appId: string, secret: string, fetcher: typeof fetch = globalFetch) {
		this.#app = appId;
		this.#secret = secret;
		this.#fetch = fetcher;
	}

	async #call<T>(method: 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
		const response = await this.#fetch(`${BASE}/apps/${this.#app}${path}`, {
			method,
			headers: { Authorization: `Bearer ${this.#secret}`, 'Content-Type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		});
		const json = (await response.json().catch(() => ({}))) as T & TracksResponse;
		if (!response.ok || json.errorCode) {
			throw new SfuError(
				`SFU ${path.split('/').pop()}: ${response.status} ${json.errorCode ?? ''}`,
				response.status
			);
		}
		return json;
	}

	/** A new session: one per device's connection. */
	async newSession(): Promise<string> {
		const json = await this.#call<{ sessionId?: string }>('POST', '/sessions/new');
		if (!json.sessionId) throw new SfuError('SFU sessions/new: no session');
		return json.sessionId;
	}

	/** Publishes a device's tracks from its offer; returns the SFU's answer. */
	async publish(
		sessionId: string,
		offer: string,
		tracks: { mid: string; trackName: string }[]
	): Promise<string> {
		const json = await this.#call<TracksResponse>('POST', `/sessions/${sessionId}/tracks/new`, {
			sessionDescription: { type: 'offer', sdp: offer },
			tracks: tracks.map((t) => ({ location: 'local', ...t }))
		});
		if (!json.sessionDescription) throw new SfuError('SFU publish: no answer');
		return json.sessionDescription.sdp;
	}

	/**
	 * Adds other sessions' tracks to `sessionId`. Returns the SFU's offer for the device to
	 * answer, and each track's result (its `mid` on the device's connection, or an error).
	 */
	async pull(
		sessionId: string,
		tracks: { sessionId: string; trackName: string; rid?: string }[]
	): Promise<{ offer?: string; tracks: SfuTrackResult[] }> {
		const json = await this.#call<TracksResponse>('POST', `/sessions/${sessionId}/tracks/new`, {
			tracks: tracks.map(({ rid, ...t }) =>
				rid
					? { location: 'remote', ...t, simulcast: simulcastOf(rid) }
					: { location: 'remote', ...t }
			)
		});
		return { offer: json.sessionDescription?.sdp, tracks: json.tracks ?? [] };
	}

	/**
	 * Swaps which picture of a camera the device receives, by its `mid` there
	 * (developers.cloudflare.com/realtime/sfu/features/simulcast/#change-the-received-layer).
	 */
	async setLayers(sessionId: string, layers: { mid: string; rid: string }[]): Promise<void> {
		const json = await this.#call<TracksResponse>('PUT', `/sessions/${sessionId}/tracks/update`, {
			tracks: layers.map(({ mid, rid }) => ({ mid, simulcast: simulcastOf(rid) }))
		});
		const failed = (json.tracks ?? []).find((t) => t.errorCode);
		if (failed) throw new SfuError(`SFU tracks/update: ${failed.errorCode}`);
	}

	/** The device's answer to the SFU's last offer. */
	async renegotiate(sessionId: string, answer: string): Promise<void> {
		await this.#call('PUT', `/sessions/${sessionId}/renegotiate`, {
			sessionDescription: { type: 'answer', sdp: answer }
		});
	}

	/**
	 * Stops sending tracks to a device, without asking it (`force`): how the room makes sure a
	 * phone stops hearing a place it left, whatever the phone does.
	 */
	async close(sessionId: string, mids: string[]): Promise<CloseResult> {
		const json = await this.#call<TracksResponse>('PUT', `/sessions/${sessionId}/tracks/close`, {
			tracks: mids.map((mid) => ({ mid })),
			force: true
		});
		const answers = new Map((json.tracks ?? []).map((track) => [track.mid, track]));
		return closeResult(mids, (mid) => answers.get(mid));
	}

	/**
	 * Streams one published microphone to `endpoint` as 48 kHz PCM over a WebSocket, for
	 * transcription (developers.cloudflare.com/realtime/sfu/media-transport-adapters/websocket-adapter/).
	 * Returns the adapter's id, to close it with.
	 */
	async openAudioAdapter(sessionId: string, trackName: string, endpoint: string): Promise<string> {
		const json = await this.#call<{ tracks?: { adapterId?: string; errorCode?: string }[] }>(
			'POST',
			'/adapters/websocket/new',
			{ tracks: [{ location: 'remote', sessionId, trackName, endpoint, outputCodec: 'pcm' }] }
		);
		const track = json.tracks?.[0];
		if (!track?.adapterId || track.errorCode)
			throw new SfuError(`SFU adapters/new: ${track?.errorCode ?? 'no adapter'}`);
		return track.adapterId;
	}

	/**
	 * Stops streaming to the adapters' endpoints, four a request, the most the SFU takes; closing
	 * a closed one is fine. A request that fails stopped none of its four.
	 */
	async closeAdapters(adapterIds: string[]): Promise<CloseResult> {
		const result: CloseResult = { closed: [], failed: [] };
		for (let i = 0; i < adapterIds.length; i += ADAPTERS_PER_REQUEST) {
			const batch = adapterIds.slice(i, i + ADAPTERS_PER_REQUEST);
			try {
				const json = await this.#call<{ tracks?: { adapterId?: string; errorCode?: string }[] }>(
					'POST',
					'/adapters/websocket/close',
					{ tracks: batch.map((adapterId) => ({ adapterId })) }
				);
				const answers = new Map((json.tracks ?? []).map((track) => [track.adapterId, track]));
				const { closed, failed } = closeResult(batch, (id) => answers.get(id));
				result.closed.push(...closed);
				result.failed.push(...failed);
			} catch (error) {
				console.error('adapter close', String(error));
				result.failed.push(...batch);
			}
		}
		return result;
	}
}

/** WebSocket adapters one request may close (developers.cloudflare.com/realtime/sfu/platform/limits/). */
const ADAPTERS_PER_REQUEST = 4;

/**
 * Sorts `ids` by the SFU's answer for each: closed, or already gone (`close_track_error`).
 * Any other error, or no answer, means it may still be sending
 * (developers.cloudflare.com/realtime/sfu/observability/error-codes/#interpret-close-results).
 */
function closeResult(
	ids: string[],
	answer: (id: string) => { errorCode?: string } | undefined
): CloseResult {
	const stopped = (id: string) => {
		const got = answer(id);
		return got !== undefined && (!got.errorCode || got.errorCode === 'close_track_error');
	};
	return { closed: ids.filter(stopped), failed: ids.filter((id) => !stopped(id)) };
}

/**
 * Keep sending the chosen picture even when bandwidth is short (`none`), and fall back to the
 * other one when the camera stops sending it (`asciibetical`: large before small).
 */
function simulcastOf(rid: string) {
	return { preferredRid: rid, priorityOrdering: 'none', ridNotAvailable: 'asciibetical' };
}

/** The SFU, when this Worker has a Realtime app. */
export function sfuOf(env: RealtimeEnv): Sfu | undefined {
	if (!env.REALTIME_APP_ID || !env.REALTIME_APP_SECRET) return undefined;
	return new Sfu(env.REALTIME_APP_ID, env.REALTIME_APP_SECRET);
}

type IceServer = { urls: string[]; username?: string; credential?: string };

const STUN: IceServer = { urls: ['stun:stun.cloudflare.com:3478'] };

/**
 * ICE servers for a device: Cloudflare's free STUN, and short-lived TURN credentials when a
 * TURN key is set (developers.cloudflare.com/realtime/turn/generate-credentials/). Port 53 is
 * left out: browsers block it and wait for it to time out.
 */
export async function iceServers(
	env: RealtimeEnv,
	fetcher: typeof fetch = globalFetch
): Promise<IceServer[]> {
	if (!env.TURN_KEY_ID || !env.TURN_KEY_SECRET) return [STUN];
	try {
		const response = await fetcher(
			`${BASE}/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
			{
				method: 'POST',
				headers: {
					Authorization: `Bearer ${env.TURN_KEY_SECRET}`,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ ttl: 6 * 60 * 60 })
			}
		);
		if (!response.ok) return [STUN];
		const json = (await response.json()) as { iceServers?: IceServer[] };
		return (json.iceServers ?? [STUN]).map((server) => ({
			...server,
			urls: server.urls.filter((url) => !/:53(\?|$)/.test(url))
		}));
	} catch {
		return [STUN];
	}
}
