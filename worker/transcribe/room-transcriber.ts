/**
 * One room's Transcriber, which records a game's call (room-record.ts). The
 * Realtime SFU streams each opted-in speaker's microphone here over a WebSocket, 50 frames a
 * second, so the Room itself never carries the audio. A speech gate cuts each stream into spoken
 * lines, each stored with who heard it. It once made the call's captions too, hence its name,
 * which a deployed object can't change without losing its place; devices write their own now
 * (features/voice/captions).
 */
import { DurableObject } from 'cloudflare:workers';
import { decodePacket, MODEL_RATE, toModelRate } from '../../src/lib/core/transcribe/pcm.ts';
import { SpeechGate, type GateEvent } from '../../src/lib/core/transcribe/speech-gate.ts';
import type { Room } from '../room.ts';
import { readersOfLine } from '../../src/lib/core/transcribe/transcribe-rules.ts';
import { lineKey, lineMetadata } from '../../src/lib/core/record/recording.ts';
import { encodeVoice } from '../../src/lib/core/record/opus.ts';
import { WEBM_TYPE, webmOf } from '../../src/lib/core/record/webm.ts';
import opusWasm from '@evan/opus/wasm/opus.wasm';

export interface TranscriberEnv {
	ROOMS: DurableObjectNamespace<Room>;
	/** Where recordings are kept, for 30 days. */
	RECORDINGS?: R2Bucket;
}

/** A stream the Room asked for: whose microphone, which room, and for which recording. */
interface Expected {
	speaker: string;
	room: string;
	record: string;
}

/** What is known of a stream while it runs; lost if the object sleeps, which only cuts a line. */
interface Live {
	gate: SpeechGate;
	/** 16 kHz samples heard so far, and when the last frame came. */
	samples: number;
	at: number;
	/** Who heard the current line start. */
	listeners?: Promise<string[]>;
}

const PATH = /^\/api\/transcribe\/([0-9a-f]{64})\/([0-9a-f]{64})$/;

export class RoomTranscriber extends DurableObject<TranscriberEnv> {
	readonly #live = new Map<string, Live>();

	/** The Room expects the SFU to stream `speaker`'s microphone to `key`, for `record`. */
	async expect(key: string, speaker: string, room: string, record: string): Promise<void> {
		await this.ctx.storage.put<Expected>(key, { speaker, room, record });
	}

	/** The Room stopped that stream: close its socket and forget it. */
	async forget(key: string): Promise<void> {
		await this.ctx.storage.delete(key);
		for (const ws of this.ctx.getWebSockets(key)) ws.close(1000, 'stopped');
		this.#live.delete(key);
	}

	async fetch(request: Request): Promise<Response> {
		const match = PATH.exec(new URL(request.url).pathname);
		if (!match || request.headers.get('Upgrade') !== 'websocket')
			return new Response('Not found', { status: 404 });
		const key = match[2];
		const expected = await this.ctx.storage.get<Expected>(key);
		if (!expected || expected.room !== match[1]) return new Response('Not found', { status: 404 });
		const [client, server] = Object.values(new WebSocketPair());
		this.ctx.acceptWebSocket(server, [key]);
		return new Response(null, { status: 101, webSocket: client });
	}

	async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		if (typeof raw === 'string') return;
		const key = this.ctx.getTags(ws)[0];
		const packet = decodePacket(new Uint8Array(raw));
		if (!key || !packet) return;
		const live = this.#liveOf(key);
		const pcm = toModelRate(packet.payload);
		live.samples += pcm.length;
		live.at = Date.now();
		this.#handle(key, live, live.gate.push(pcm));
	}

	async webSocketClose(ws: WebSocket): Promise<void> {
		const key = this.ctx.getTags(ws)[0];
		const live = key && this.#live.get(key);
		if (live) this.#handle(key, live, live.gate.flush());
		if (key) this.#live.delete(key);
	}

	#liveOf(key: string): Live {
		let live = this.#live.get(key);
		if (!live) {
			live = { gate: new SpeechGate(), samples: 0, at: Date.now() };
			this.#live.set(key, live);
		}
		return live;
	}

	#handle(key: string, live: Live, events: GateEvent[]): void {
		for (const event of events) {
			if (event.kind === 'start') {
				live.listeners = this.#listeners(key);
				continue;
			}
			const { listeners } = live;
			live.listeners = undefined;
			// A click or a cough: nothing to keep.
			if (!event.pcm.length || !listeners) continue;
			// Wall-clock times from the stream's own sample clock.
			const msAgo = (sample: number) => ((live.samples - sample) * 1000) / MODEL_RATE;
			const startedAt = Math.round(live.at - msAgo(event.start));
			const endedAt = Math.round(live.at - msAgo(event.start + event.pcm.length));
			this.ctx.waitUntil(this.#record(key, event.pcm, startedAt, endedAt, listeners));
		}
	}

	/** Who hears the speaker now. */
	async #listeners(key: string): Promise<string[]> {
		const expected = await this.ctx.storage.get<Expected>(key);
		return expected ? this.#room(expected.room).listeners(expected.speaker) : [];
	}

	/**
	 * Writes a finished line to the recording, for the people who heard all of it live: those
	 * who heard its start and still hear the speaker at its end. Nobody, nothing is kept.
	 */
	async #record(
		key: string,
		pcm: Int16Array,
		startedAt: number,
		endedAt: number,
		listeners: Promise<string[]>
	): Promise<void> {
		const expected = await this.ctx.storage.get<Expected>(key);
		if (!expected || !this.env.RECORDINGS) return;
		try {
			const atStart = await listeners;
			if (!atStart.length) return;
			const atEnd = await this.#listeners(key);
			const readers = readersOfLine(atStart, atEnd);
			if (!readers.length) return;
			const line = {
				id: crypto.randomUUID(),
				speaker: expected.speaker,
				startedAt,
				endedAt,
				readers
			};
			// Opus in WebM, about a tenth the size of the 16 kHz samples (opus.ts).
			const file = webmOf(await encodeVoice(opusWasm, pcm), pcm.length);
			// Asked again after encoding: a yes taken back, or an account deleted, meanwhile keeps
			// nothing (room-record.ts recordAccountGone).
			if (!(await this.#listeners(key)).length) return;
			await this.env.RECORDINGS.put(lineKey(expected.record, line.id), file, {
				httpMetadata: { contentType: WEBM_TYPE },
				customMetadata: lineMetadata(line)
			});
		} catch (error) {
			console.error('record line', String(error));
		}
	}

	#room(hex: string) {
		return this.env.ROOMS.get(this.env.ROOMS.idFromString(hex));
	}
}
