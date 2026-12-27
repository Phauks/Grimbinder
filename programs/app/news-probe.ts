/**
 * For the workflow: stands in for our site's end of a computer's notifications
 * (worker/app-line.ts), as a pull request's isn't live yet. An app built with `--features probe`
 * opens its line to `PROBE_NEWS`.
 *   node news-probe.ts <port>     `GET /send` sends one, and answers once the app has shown it
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { Duplex } from 'node:stream';

/** Every message here is under 126 bytes, or under 64 KiB on the way out. */
function frame(text: string): Buffer {
	const words = Buffer.from(text);
	const length = Buffer.from([0x81, 126, words.length >> 8, words.length & 255]);
	return Buffer.concat([length, words]);
}
function read(frame: Buffer): string {
	const mask = frame.subarray(2, 6);
	return Buffer.from(
		frame.subarray(6, 6 + (frame[1] & 127)).map((b, i) => b ^ mask[i % 4])
	).toString();
}
const sha = (kind: string, text: string) => createHash(kind).update(text);

let line: Duplex | undefined;
let shown: (() => void) | undefined;
let id = 0;

const server = createServer((_, response) => {
	if (!line) return void response.writeHead(404).end('No app has opened its line\n');
	const news = {
		title: 'Fog night',
		body: 'Starts {when}',
		tag: 'probe',
		open: '/downloads',
		at: Date.now()
	};
	shown = () => response.end('The app has shown it\n');
	line.write(frame(JSON.stringify({ id: ++id, news })));
});
server.on('upgrade', (request, socket) => {
	const secret = request.headers.authorization?.replace('Bearer ', '') ?? '';
	if (request.url !== `/api/app/line/${sha('sha256', secret).digest('hex')}`)
		return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
	const key = `${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`;
	socket.write(
		`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${sha('sha1', key).digest('base64')}\r\n\r\n`
	);
	socket.on('data', (data: Buffer) => {
		const kind = data[0] & 15;
		// An empty pong for a ping.
		if (kind === 9) socket.write(Buffer.from([0x8a, 0]));
		if (kind === 1 && read(data) === String(id)) shown?.();
	});
	socket.on('error', () => {});
	line = socket;
});
server.listen(Number(process.argv[2]), '127.0.0.1');
