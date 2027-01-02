import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FetchOptions } from '#lib/ui/fetch.ts';

const asked: string[] = [];
let answer: (link: string, signal?: AbortSignal | null) => Response;
vi.mock('#lib/ui/fetch.ts', () => ({
	SLOW_FETCH_TIMEOUT_MS: 60_000,
	fetchWithTimeout: async (link: string, { signal }: FetchOptions) => {
		asked.push(link);
		return answer(link, signal);
	}
}));
vi.mock('#lib/features/account/account.svelte.ts', () => ({ account: { status: 'signed-out' } }));
vi.mock('#lib/features/account/account-api.ts', () => ({ callForFile: vi.fn() }));
const { loadedPicture } = await import('./sheet.ts');

// A very large picture on Steam, and the smaller copy Steam makes of it.
const LINK = 'https://steamusercontent-a.akamaihd.net/ugc/1/A/';
const BYTES = 4_000_000;
const JPEG = [0xff, 0xd8, 0xff];
const isSmall = (link: string) => link.includes('imw=5000');

/** A picture that comes in `parts`, one every `ms`; `cancelled` once nobody reads on. */
function original(parts: number, ms: number, start = JPEG) {
	const was = { cancelled: false };
	let sent = 0;
	const body = new ReadableStream<Uint8Array>({
		async pull(controller) {
			if (sent) await new Promise((resolve) => setTimeout(resolve, ms));
			if (was.cancelled) return;
			const part = new Uint8Array(BYTES / parts);
			if (!sent) part.set(start);
			controller.enqueue(part);
			if (++sent === parts) controller.close();
		},
		cancel() {
			was.cancelled = true;
		}
	});
	const headers = { 'Content-Length': String(BYTES), 'Content-Type': 'image/png' };
	return { was, response: new Response(body, { headers }) };
}
const small = () =>
	new Response(new Uint8Array(1000), {
		headers: { 'Content-Length': '1000', 'Content-Type': 'image/jpeg' }
	});

describe('a very large picture on Steam', () => {
	afterEach(() => {
		asked.length = 0;
	});

	it('comes as the smaller copy when it is slow itself, and is given up then', async () => {
		const { was, response } = original(40, 50);
		answer = (link) => (isSmall(link) ? small() : response);
		expect((await loadedPicture(LINK, 'sheet'))?.size).toBe(1000);
		expect(was.cancelled).toBe(true);
	});

	it('comes as it was made when it is quick', async () => {
		const { response } = original(4, 5);
		answer = () => response;
		expect((await loadedPicture(LINK, 'sheet'))?.size).toBe(BYTES);
		expect(asked).toEqual([LINK]);
	});

	it('comes as it was made when Steam has no smaller copy, or sends the same one', async () => {
		for (const other of [
			() => new Response(null, { status: 500 }),
			() => original(1, 0).response
		]) {
			const { response } = original(20, 50);
			answer = (link) => (isSmall(link) ? other() : response);
			expect((await loadedPicture(LINK, 'sheet'))?.size).toBe(BYTES);
		}
		expect(asked.filter(isSmall)).toHaveLength(2);
	});

	it('is asked for again when the smaller copy breaks off', async () => {
		let times = 0;
		answer = (link) => {
			if (!isSmall(link)) return original(++times === 1 ? 40 : 1, 50).response;
			const broken = new ReadableStream({ start: (c) => c.error(new Error('gone')) });
			return new Response(broken, { headers: { 'Content-Length': '1000' } });
		};
		expect((await loadedPicture(LINK, 'sheet'))?.size).toBe(BYTES);
		expect(times).toBe(2);
	});

	it('stays as it was made when it may be see-through, which a smaller copy is not', async () => {
		const { response } = original(20, 50, [0x89, 0x50, 0x4e, 0x47]);
		answer = () => response;
		expect((await loadedPicture(LINK, 'sheet'))?.size).toBe(BYTES);
		expect(asked).toEqual([LINK]);
	});
});
