/**
 * The page a game is streamed through (plan M175), as it sits in the room: it joins with its
 * link's secret, is told only what the room lets viewers see (core/stream), and receives, never
 * sends, the voices and cameras of those who said yes. The room decides who arrives
 * (worker/room-stream.ts); this shows what comes. From the Storyteller's own computer it comes
 * locked, always through our relay: nobody asked whoever streams to show that computer their address.
 */
import {
	arrived,
	closedTracks,
	NO_TRACKS,
	playing,
	type RemoteTracks
} from '#lib/core/sync/remote-tracks.ts';
import type { ServerMessage } from '#lib/core/sync/room.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import type { IncomingTrack, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { ROOM_PROTOCOL } from '#lib/core/sync/room-version.ts';
import type { StreamServerMessage } from '#lib/core/stream/stream-protocol.ts';
import { heardTable, type StreamedTable } from '#lib/core/stream/stream-table.ts';
import type { ShownStream } from '#lib/core/stream/stream-view.ts';
import { RoomSocket } from '#lib/features/room/room-socket.svelte.ts';
import { CallLock } from '#lib/features/voice/call-lock.ts';
import { gathered } from '#lib/features/voice/call-media.ts';
import type { RemoteMedia } from '#lib/features/voice/voice-call.svelte.ts';

/** How long a connection that dropped may take to mend itself before the page connects afresh. */
const GRACE_MS = 5000;
/** The first wait before connecting afresh; each one after it is twice as long, up to the longest. */
const RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;

export class StreamRoom {
	/** What viewers see now; none until the room has let the page in. */
	view = $state.raw<ShownStream>();
	/** What lies on the open table, when that is what is streamed. */
	table = $state.raw<StreamedTable>();
	/** The stream ended, or this link no longer opens one. */
	over = $state(false);
	#tracks = $state.raw<RemoteTracks<RemoteMedia>>(NO_TRACKS);
	readonly code: string;
	readonly #socket: RoomSocket;
	readonly #unlisten: () => void;
	#pc: RTCPeerConnection | undefined;
	/** Opens what arrives, while the Storyteller's own computer carries the call. */
	#lock: CallLock | undefined;
	#incoming: Record<string, IncomingTrack> = {};
	/** Connecting or connected, or waiting to connect afresh. */
	#joined = false;
	#retry: ReturnType<typeof setTimeout> | undefined;
	#attempt = 0;
	#chain: Promise<void> = Promise.resolve();

	constructor(code: string, secret: string) {
		this.code = code;
		const hello = { type: 'hello', role: 'stream', key: secret, protocol: ROOM_PROTOCOL } as const;
		this.#socket = new RoomSocket(code, hello, () => {});
		this.#unlisten = this.#socket.listenForVoice({
			// The room knows this page by its socket, so a new one starts with nothing.
			opened: () => this.#leave(),
			receive: (message) => this.#receive(message)
		});
	}

	/** The voices and cameras arriving now. */
	get media(): readonly RemoteMedia[] {
		return this.#tracks.shown;
	}

	/** The browser's counts of the page's connection, while there is one. */
	stats(): Promise<RTCStatsReport> | undefined {
		return this.#pc?.getStats();
	}

	/** The connection to the room is lost and being made again. */
	get offline(): boolean {
		return this.#socket.status === 'offline';
	}

	/** The room turned the page away for good: an older build than it needs, or a closed room. */
	get refused(): boolean {
		return this.#socket.status === 'refused' || this.#socket.status === 'closed';
	}

	stop(): void {
		this.#leave();
		this.#unlisten();
		this.#socket.stop();
	}

	#send(message: { type: string; sdp?: string; locked?: true }): void {
		// The room's own protocol doesn't list the call's messages.
		this.#socket.send(message as never);
	}

	#receive(raw: ServerMessage): void {
		const message = raw as unknown as VoiceServerMessage | StreamServerMessage;
		switch (message.type) {
			case 'stream-view':
				this.view = message;
				if (!message.call) this.#leave();
				else if (!this.#joined) this.#join();
				return;
			case 'stream-table':
			case 'stream-table-change':
			case 'stream-table-hold':
				this.table = heardTable(this.table, message);
				return;
			case 'stream-over':
				this.over = true;
				this.view = undefined;
				this.table = undefined;
				this.stop();
				return;
			case 'voice-ice':
				this.#connect(message);
				return;
			case 'voice-keys':
				this.#lock?.keys(message);
				return;
			case 'voice-offer':
				this.#queue(async () => {
					const pc = this.#pc;
					if (!pc) return;
					for (const track of message.tracks) this.#incoming[track.mid] = track;
					await pc.setRemoteDescription({ type: 'offer', sdp: message.sdp });
					await pc.setLocalDescription(await pc.createAnswer());
					await gathered(pc);
					if (pc === this.#pc)
						this.#send({ type: 'voice-answer', sdp: pc.localDescription?.sdp ?? '' });
				});
				return;
			case 'voice-closed':
				this.#tracks = closedTracks(this.#tracks, message.mids);
				for (const mid of message.mids) delete this.#incoming[mid];
				return;
			case 'voice-error':
			case 'voice-unavailable':
				this.#again();
		}
	}

	#join(): void {
		this.#joined = true;
		this.#send({ type: 'voice-join', ...(CallLock.opens && { locked: true }) });
	}

	#leave(): void {
		clearTimeout(this.#retry);
		this.#retry = undefined;
		this.#joined = false;
		this.#attempt = 0;
		this.#close();
	}

	#close(): void {
		this.#pc?.close();
		this.#pc = undefined;
		this.#lock?.stop();
		this.#lock = undefined;
		this.#tracks = NO_TRACKS;
		this.#incoming = {};
	}

	/** Connects afresh after a while, longer each time, unless the call has gone meanwhile. */
	#again(after = Math.min(RETRY_MS * 2 ** this.#attempt, MAX_RETRY_MS)): void {
		if (this.#retry) return;
		this.#retry = setTimeout(() => {
			this.#retry = undefined;
			this.#attempt++;
			this.#close();
			this.#join();
		}, after);
	}

	#connect({ iceServers, locked }: Extract<VoiceServerMessage, { type: 'voice-ice' }>): void {
		this.#close();
		this.#lock = locked && new CallLock();
		const pc = new RTCPeerConnection({
			iceServers,
			bundlePolicy: 'max-bundle',
			...(locked && { iceTransportPolicy: 'relay', ...CallLock.connection })
		});
		pc.addEventListener('track', ({ track, receiver, transceiver: { mid } }) => {
			const incoming = mid ? this.#incoming[mid] : undefined;
			if (pc !== this.#pc || !mid || !incoming) return;
			this.#lock?.open(receiver, incoming, track.kind as MediaKind);
			const media: RemoteMedia = {
				mid,
				speaker: incoming.speaker,
				kind: track.kind as MediaKind,
				stream: new MediaStream([track])
			};
			this.#tracks = arrived(this.#tracks, media, !track.muted);
			track.addEventListener('unmute', () => {
				if (pc === this.#pc) this.#tracks = playing(this.#tracks, mid);
			});
		});
		pc.addEventListener('connectionstatechange', () => {
			if (pc !== this.#pc) return;
			const state = pc.connectionState;
			if (state === 'connected') {
				clearTimeout(this.#retry);
				this.#retry = undefined;
				this.#attempt = 0;
				this.#send({ type: 'voice-connected' });
			} else if (state === 'disconnected') this.#again(GRACE_MS);
			else if (state === 'failed') {
				clearTimeout(this.#retry);
				this.#retry = undefined;
				this.#again();
			}
		});
		this.#pc = pc;
	}

	#queue(step: () => Promise<void>): void {
		this.#chain = this.#chain.then(step).catch((error) => {
			console.warn('stream', error);
			this.#again();
		});
	}
}
