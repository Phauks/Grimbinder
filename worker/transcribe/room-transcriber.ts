/**
 * One room's Transcriber (spike, design: https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW).
 * The Realtime SFU streams each opted-in speaker's microphone here over a WebSocket, 50 frames
 * a second, so the Room itself never carries the audio. A speech gate cuts each stream into
 * spoken lines, each line goes to every model in `TRANSCRIBERS`, and the text goes back to the
 * Room, which sends it to the people who heard it. No audio or text is stored here.
 *
 * A speaker's own device may cut and compress its lines itself (features/voice/own-captions.ts)
 * and post each to the same path: once as it starts, once with the sound.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	decodePacket,
	MODEL_RATE,
	toModelRate,
	wavFile
} from '../../src/lib/core/transcribe/pcm.ts';
import {
	GATE_DEFAULTS,
	SpeechGate,
	type GateEvent
} from '../../src/lib/core/transcribe/speech-gate.ts';
import type { Clip, Hints, TranscriptLine } from '../../src/lib/core/transcribe/transcriber.ts';
import {
	allowedBytes,
	LINE_HEADER,
	MAX_LINE_BYTES
} from '../../src/lib/core/transcribe/own-lines.ts';
import { readCappedBytes } from '../../src/lib/core/sync/request-body.ts';
import type { Room } from '../room.ts';
import { transcribersOf, type TranscribeEnv } from './adapters/index.ts';
import { readersOfLine } from '../../src/lib/core/transcribe/transcribe-rules.ts';
import { lineKey, lineMetadata } from '../../src/lib/core/record/recording.ts';
import { encodeVoice } from '../../src/lib/core/record/opus.ts';
import { WEBM_TYPE, webmOf } from '../../src/lib/core/record/webm.ts';
import opusWasm from '@evan/opus/wasm/opus.wasm';

export interface TranscriberEnv extends TranscribeEnv {
	ROOMS: DurableObjectNamespace<Room>;
	/** Recording (test builds only, room-record.ts). */
	RECORDINGS?: R2Bucket;
}

/** What a stream is for: transcribing, recording to the recording `record`, or both. */
export interface StreamPurpose {
	transcribe: boolean;
	record?: string;
}

/** A stream the Room asked for: whose microphone, which room, the room's hints, and what for. */
interface Expected extends StreamPurpose {
	speaker: string;
	room: string;
	hints: Hints;
}

/** What is known of a stream while it runs; lost if the object sleeps, which only cuts a line. */
interface Live {
	gate: SpeechGate;
	/** 16 kHz samples heard so far, and when the last frame came. */
	samples: number;
	at: number;
	/** The current line's readers when it started (transcript, recording), and its first sample. */
	line?: { start: number; readers: Promise<string[]>; listeners: Promise<string[]> };
}

/** The lines a speaker's own device sends, kept as the object may sleep between two requests. */
interface OwnLines {
	/** When the first one started, and how much sound has come since. */
	since: number;
	bytes: number;
	/** Lines started and not sent yet, by number: when, and who read the speaker then. */
	started: Record<number, { at: number; readers: string[] }>;
}

/** A line's start is forgotten once this many newer ones started: it was a cough. */
const STARTS_KEPT = 3;
const ownKey = (key: string) => `own:${key}`;

const PATH = /^\/api\/transcribe\/([0-9a-f]{64})\/([0-9a-f]{64})$/;

export class RoomTranscriber extends DurableObject<TranscriberEnv> {
	readonly #live = new Map<string, Live>();

	/** The Room expects the SFU to stream `speaker`'s microphone to `key`, for `purpose`. */
	async expect(
		key: string,
		speaker: string,
		room: string,
		hints: Hints,
		purpose: StreamPurpose
	): Promise<void> {
		await this.ctx.storage.put<Expected>(key, { speaker, room, hints, ...purpose });
	}

	/** The Room stopped that stream: close its socket and forget it. */
	async forget(key: string): Promise<void> {
		await this.ctx.storage.delete([key, ownKey(key)]);
		for (const ws of this.ctx.getWebSockets(key)) ws.close(1000, 'stopped');
		this.#live.delete(key);
	}

	async fetch(request: Request): Promise<Response> {
		const match = PATH.exec(new URL(request.url).pathname);
		if (match && request.method === 'POST') return this.#own(match[1], match[2], request);
		if (!match || request.headers.get('Upgrade') !== 'websocket')
			return new Response('Not found', { status: 404 });
		const key = match[2];
		const expected = await this.ctx.storage.get<Expected>(key);
		if (!expected || expected.room !== match[1]) return new Response('Not found', { status: 404 });
		const [client, server] = Object.values(new WebSocketPair());
		this.ctx.acceptWebSocket(server, [key]);
		return new Response(null, { status: 101, webSocket: client });
	}

	/**
	 * A line from the speaker's own device, by its number (`LINE_HEADER`). With no body it has just
	 * started: who reads the speaker then is the Room's word, never the device's, so someone who
	 * walks in halfway doesn't get it. With one, that is the whole line's sound.
	 */
	async #own(room: string, key: string, request: Request): Promise<Response> {
		const expected = await this.ctx.storage.get<Expected>(key);
		const line = Number(request.headers.get(LINE_HEADER) ?? NaN);
		if (expected?.room !== room || !Number.isSafeInteger(line) || line < 0)
			return new Response('Not found', { status: 404 });
		const file = await readCappedBytes(request, MAX_LINE_BYTES);
		if (!file) return new Response('Too long', { status: 413 });
		const now = Date.now();
		const readers = file.length ? [] : await this.#readers(key, false);
		const own = (await this.ctx.storage.get<OwnLines>(ownKey(key))) ?? {
			since: now,
			bytes: 0,
			started: {}
		};
		if (!file.length) {
			own.started[line] = { at: now, readers };
			const old = Object.keys(own.started)
				.map(Number)
				.sort((a, b) => b - a)
				.slice(STARTS_KEPT);
			for (const number of old) delete own.started[number];
			await this.ctx.storage.put(ownKey(key), own);
			return new Response(null, { status: 204 });
		}
		const started = own.started[line];
		delete own.started[line];
		own.bytes += file.length;
		if (own.bytes > allowedBytes(now - own.since)) return new Response('Too much', { status: 429 });
		await this.ctx.storage.put(ownKey(key), own);
		if (started) {
			// The start is said once speech is sure, and the sound follows the pause that ends it.
			const startedAt = started.at - GATE_DEFAULTS.beforeMs - GATE_DEFAULTS.startMs;
			const endedAt = Math.max(startedAt, now - GATE_DEFAULTS.pauseMs);
			const sound = { file, type: 'audio/webm' as const };
			this.ctx.waitUntil(this.#transcribe(key, sound, startedAt, endedAt, started.readers));
		}
		return new Response(null, { status: 204 });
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
				live.line = {
					start: event.start,
					readers: this.#readers(key, false),
					listeners: this.#readers(key, true)
				};
				continue;
			}
			const line = live.line;
			live.line = undefined;
			// A click or a cough: nothing to send.
			if (!event.pcm.length || !line) continue;
			// Wall-clock times from the stream's own sample clock.
			const msAgo = (sample: number) => ((live.samples - sample) * 1000) / MODEL_RATE;
			const startedAt = Math.round(live.at - msAgo(event.start));
			const endedAt = Math.round(live.at - msAgo(event.start + event.pcm.length));
			this.ctx.waitUntil(
				this.#transcribe(
					key,
					{ file: wavFile(event.pcm), type: 'audio/wav' },
					startedAt,
					endedAt,
					line.readers
				)
			);
			this.ctx.waitUntil(this.#record(key, event.pcm, startedAt, endedAt, line.listeners));
		}
	}

	/** Who hears the speaker now: for the transcript, or (`record`) for the recording. */
	async #readers(key: string, record: boolean): Promise<string[]> {
		const expected = await this.ctx.storage.get<Expected>(key);
		if (!expected || (record ? !expected.record : expected.transcribe === false)) return [];
		return this.#room(expected.room).transcript({ speaker: expected.speaker, record });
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
		if (!expected?.record || !this.env.RECORDINGS) return;
		try {
			const atStart = await listeners;
			if (!atStart.length) return;
			const atEnd = await this.#readers(key, true);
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

	async #transcribe(
		key: string,
		sound: Pick<Clip, 'file' | 'type'>,
		startedAt: number,
		endedAt: number,
		readers: string[] | Promise<string[]>
	): Promise<void> {
		const expected = await this.ctx.storage.get<Expected>(key);
		const atStart = await Promise.resolve(readers).catch(() => []);
		if (!expected || !atStart.length) return;
		const clip = { speaker: expected.speaker, ...sound };
		await Promise.all(
			transcribersOf(this.env).map(async (model) => {
				try {
					const heard = await model.transcribe(clip, expected.hints);
					if (!heard.text) return;
					const line: TranscriptLine = {
						id: crypto.randomUUID(),
						speaker: expected.speaker,
						text: heard.text,
						model: model.model,
						startedAt,
						endedAt,
						heardAt: Date.now()
					};
					await this.#room(expected.room).transcript({ line, atStart });
				} catch (error) {
					console.error('transcribe', model.model, String(error));
				}
			})
		);
	}
}
