import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	DRAFT_CLOSED,
	type DraftFile,
	type DraftFromServer,
	type DraftToServer
} from '#lib/core/drafts/draft-protocol.ts';
import { DraftOrder } from '#lib/core/drafts/order.ts';
import { ROOM_PING } from '#lib/core/sync/room-ping.ts';
import { Together } from './together.svelte.ts';

const ITEM = 'abcdefghij';
const file = (name: string): DraftFile => ({ file: { id: 'quiet', name } });

/** A server with one draft, which takes changes as worker/drafts/item-draft.ts does. */
class Server {
	order = new DraftOrder(file('Quiet'));
	sockets: FakeSocket[] = [];
	heard = new Map<string, number>();
	/** Takes nothing and answers nothing: the connection is gone and neither side knows. */
	deaf = false;

	joins(socket: FakeSocket) {
		this.sockets.push(socket);
		socket.gets({
			type: 'draft',
			you: socket.device,
			draft: this.order.file as DraftFile,
			seq: this.order.seq,
			from: 1_000_000,
			newest: 1_000_000,
			heard: this.heard.get(socket.device) ?? 0
		});
	}

	takes(socket: FakeSocket, message: DraftToServer) {
		if (message.type !== 'edit') return;
		const done = this.order.take(socket.device, message.n, this.order.aim(message.steps));
		this.heard.set(socket.device, message.n);
		for (const other of this.sockets) other.gets({ type: 'edit', ...done });
	}
}

let server: Server;
let reachable: boolean;

class FakeSocket {
	static readonly OPEN = 1;
	readyState = 0;
	onmessage?: (event: { data: string }) => void;
	onclose?: (event: { code: number }) => void;
	readonly device: string;
	constructor(url: string) {
		this.device = new URL(url).pathname.split('/').at(-1)!;
		setTimeout(() => {
			if (server.deaf) return;
			if (!reachable) return this.ends(1006);
			this.readyState = 1;
			server.joins(this);
		});
	}
	gets(message: DraftFromServer) {
		this.onmessage?.({ data: JSON.stringify(message) });
	}
	send(data: string) {
		if (!server.deaf && data !== ROOM_PING) server.takes(this, JSON.parse(data) as DraftToServer);
	}
	close() {
		this.ends(1000);
	}
	ends(code: number) {
		if (this.readyState === 3) return;
		this.readyState = 3;
		server.sockets = server.sockets.filter((other) => other !== this);
		this.onclose?.({ code });
	}
}

const told = { refused: vi.fn(), ended: vi.fn(), published: vi.fn(), called: vi.fn() };
const opened: Together[] = [];
async function open(): Promise<Together> {
	const together = new Together(told);
	opened.push(together);
	together.open(ITEM);
	await vi.advanceTimersByTimeAsync(1);
	return together;
}
const rename = (together: Together, field: string, value: string) =>
	together.change({ file: { ...together.draft!.file, [field]: value } });

describe('Together', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		localStorage.clear();
		server = new Server();
		reachable = true;
		vi.stubGlobal('WebSocket', FakeSocket);
	});
	afterEach(() => {
		for (const together of opened.splice(0)) together.leave();
		vi.unstubAllGlobals();
		vi.useRealTimers();
		vi.clearAllMocks();
	});

	it('shows a change here at once, and on the other devices in a moment', async () => {
		const one = await open();
		const two = await open();
		rename(one, 'name', 'Loud');
		expect(one.draft!.file.name).toBe('Loud');
		expect(two.draft!.file.name).toBe('Quiet');
		await vi.advanceTimersByTimeAsync(200);
		expect(two.draft!.file.name).toBe('Loud');
	});

	it('keeps what is being typed when someone else’s change arrives', async () => {
		const one = await open();
		const two = await open();
		rename(one, 'name', 'Loud');
		rename(two, 'about', 'Hush.');
		await vi.advanceTimersByTimeAsync(200);
		for (const { draft } of [one, two]) {
			expect(draft!.file).toEqual({ id: 'quiet', name: 'Loud', about: 'Hush.' });
		}
	});

	it('goes on without a connection, and sends the changes when it is back', async () => {
		const one = await open();
		const two = await open();
		reachable = false;
		server.sockets[0].ends(1006);
		expect(one.online).toBe(false);
		rename(one, 'about', 'Made on a train.');
		rename(two, 'name', 'Loud');
		await vi.advanceTimersByTimeAsync(5_000);
		expect(one.draft!.file.about).toBe('Made on a train.');
		reachable = true;
		await vi.advanceTimersByTimeAsync(31_000);
		expect(one.online).toBe(true);
		for (const { draft } of [one, two]) {
			expect(draft!.file).toEqual({ id: 'quiet', name: 'Loud', about: 'Made on a train.' });
		}
	});

	it('keeps an offline change on the device after the app closes, and sends it once', async () => {
		const one = await open();
		reachable = false;
		server.sockets[0].ends(1006);
		rename(one, 'name', 'Later');
		one.leave();
		reachable = true;
		const again = await open();
		expect(again.draft!.file.name).toBe('Later');
		expect((server.order.file as DraftFile).file.name).toBe('Later');
		expect(server.order.seq).toBe(1);
		again.leave();
		expect(localStorage.length).toBe(0);
	});

	it('notices a connection that stopped answering', async () => {
		const one = await open();
		server.deaf = true;
		await vi.advanceTimersByTimeAsync(15_000 + 10_000);
		expect(one.online).toBe(false);
	});

	it('drops its copy when this person no longer works on the item', async () => {
		const one = await open();
		rename(one, 'name', 'Mine');
		server.sockets[0].ends(DRAFT_CLOSED.out);
		expect(told.ended).toHaveBeenCalledWith('out');
		expect(one.item).toBeUndefined();
		expect(one.draft).toBeUndefined();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(localStorage.length).toBe(0);
		expect(server.sockets).toEqual([]);
	});
});
