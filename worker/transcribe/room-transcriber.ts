/**
 * One room's Transcriber (spike, design: https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW).
 * The Realtime SFU streams each opted-in speaker's microphone here over a WebSocket, 50 frames
 * a second, so the Room itself never carries the audio. A speech gate cuts each stream into
 * spoken lines, each line goes to every model in `TRANSCRIBERS`, and the text goes back to the
 * Room, which sends it to the people who heard it. No audio or text is stored here.
 */
import { DurableObject } from 'cloudflare:workers';
import { decodePacket, MODEL_RATE, toModelRate } from '../../src/lib/core/transcribe/pcm.ts';
import { SpeechGate, type GateEvent } from '../../src/lib/core/transcribe/speech-gate.ts';
import type { Hints, TranscriptLine } from '../../src/lib/core/transcribe/transcriber.ts';
import type { Room } from '../room.ts';
import { transcribersOf, type TranscribeEnv } from './adapters/index.ts';

export interface TranscriberEnv extends TranscribeEnv {
	ROOMS: DurableObjectNamespace<Room>;
}

/** A stream the Room asked for: whose microphone, which room, and the room's hints. */
interface Expected {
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
	/** The current line's readers when it started, and its first sample. */
	line?: { start: number; readers: Promise<string[]> };
}

const PATH = /^\/api\/transcribe\/([0-9a-f]{64})\/([0-9a-f]{64})$/;

export class RoomTranscriber extends DurableObject<TranscriberEnv> {
	readonly #live = new Map<string, Live>();

	/** The Room expects the SFU to stream `speaker`'s microphone to `key`. */
	async expect(key: string, speaker: string, room: string, hints: Hints): Promise<void> {
		await this.ctx.storage.put<Expected>(key, { speaker, room, hints });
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
				live.line = { start: event.start, readers: this.#readers(key) };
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
				this.#transcribe(key, event.start, event.pcm, startedAt, endedAt, line.readers)
			);
		}
	}

	async #readers(key: string): Promise<string[]> {
		const expected = await this.ctx.storage.get<Expected>(key);
		if (!expected) return [];
		return this.#room(expected.room).transcript({ speaker: expected.speaker });
	}

	#room(hex: string) {
		return this.env.ROOMS.get(this.env.ROOMS.idFromString(hex));
	}

	async #transcribe(
		key: string,
		start: number,
		pcm: Int16Array,
		startedAt: number,
		endedAt: number,
		readers: Promise<string[]>
	): Promise<void> {
		const expected = await this.ctx.storage.get<Expected>(key);
		const atStart = await readers.catch(() => []);
		if (!expected || !atStart.length) return;
		const clip = { speaker: expected.speaker, start, pcm };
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
