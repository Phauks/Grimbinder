import type { Page, WebSocketRoute } from '@playwright/test';
import type { ShownStream } from '../src/lib/core/stream/stream-view.ts';

/** Someone who said yes: a voice, a camera, or both, made in the browser. */
export interface Sender {
	speaker: string;
	/** The hum of their voice, in hertz; none sends no voice. */
	hum?: number;
	/** The one colour their camera shows; none sends no camera. */
	colour?: string;
}

/**
 * A room that streams a game, for the page a streamer adds to OBS: `page` is told each view it is
 * given, and receives real voices and cameras over a real connection from `studio`, another page of
 * the same browser, which stands in for the call service.
 */
export async function streamRoom(page: Page, studio: Page, senders: readonly Sender[]) {
	let socket: WebSocketRoute | undefined;
	const said: string[] = [];
	const tell = (message: unknown) => socket?.send(JSON.stringify(message));
	let view: ShownStream | undefined;

	await studio.evaluate((who) => {
		const audio = new AudioContext();
		const sources = who.map(({ speaker, hum, colour }) => {
			const tracks: MediaStreamTrack[] = [];
			const loud = audio.createGain();
			loud.gain.value = 0;
			if (hum) {
				const tone = new OscillatorNode(audio, { frequency: hum });
				const out = audio.createMediaStreamDestination();
				tone.connect(loud).connect(out);
				tone.start();
				tracks.push(...out.stream.getTracks());
			}
			if (colour) {
				const canvas = Object.assign(document.createElement('canvas'), {
					width: 320,
					height: 240
				});
				const pen = canvas.getContext('2d')!;
				setInterval(() => {
					pen.fillStyle = colour;
					pen.fillRect(0, 0, 320, 240);
				}, 50);
				tracks.push(...canvas.captureStream(20).getTracks());
			}
			return { speaker, loud, tracks };
		});
		let pc: RTCPeerConnection;
		Object.assign(window, {
			talk: (speakers: string[]) => {
				for (const { speaker, loud } of sources)
					loud.gain.value = speakers.includes(speaker) ? 0.5 : 0;
			},
			offer: async () => {
				await audio.resume();
				pc?.close();
				pc = new RTCPeerConnection();
				const sent = sources.flatMap(({ speaker, tracks }) =>
					tracks.map((track) => ({
						speaker,
						track,
						way: pc.addTransceiver(track, { direction: 'sendonly' })
					}))
				);
				await pc.setLocalDescription(await pc.createOffer());
				// Its own address is enough: both pages are in this browser.
				await new Promise((done) => {
					pc.addEventListener('icecandidate', done);
					setTimeout(done, 2000);
				});
				return {
					type: 'voice-offer',
					sdp: pc.localDescription!.sdp,
					tracks: sent.map(({ speaker, track, way }) => ({
						mid: way.mid!,
						speaker,
						track: `${speaker}-${track.kind}`
					}))
				};
			},
			answer: (sdp: string) => pc.setRemoteDescription({ type: 'answer', sdp })
		});
	}, senders);

	await page.routeWebSocket(/\/api\/room/, (ws) => {
		socket = ws;
		ws.onMessage(async (data) => {
			const message = JSON.parse(String(data)) as { type: string; sdp?: string };
			said.push(message.type);
			if (message.type === 'hello' && view) tell(view);
			else if (message.type === 'voice-join') {
				tell({ type: 'voice-ice', iceServers: [] });
				tell(await studio.evaluate(() => (window as never as { offer(): unknown }).offer()));
			} else if (message.type === 'voice-answer')
				await studio.evaluate(
					(sdp) => (window as never as { answer(sdp: string): Promise<void> }).answer(sdp),
					message.sdp!
				);
		});
	});

	return {
		/** What the page has sent the room, by type, in order. */
		said,
		tell,
		/** What viewers may see now. */
		show(next: ShownStream) {
			view = next;
			tell(next);
		},
		/** Only these people are talking. */
		talk: (...speakers: string[]) =>
			studio.evaluate(
				(who) => (window as never as { talk(who: string[]): void }).talk(who),
				speakers
			)
	};
}
