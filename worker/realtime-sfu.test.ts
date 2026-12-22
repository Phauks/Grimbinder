import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sfu } from './realtime-sfu.ts';

/** An SFU that answers each request with the next of `answers`, noting what it was asked. */
function sfuAnswering(...answers: { status?: number; body: unknown }[]) {
	const asked: { path: string; body: { tracks: Record<string, string>[] } }[] = [];
	const fetcher = (async (url: string, init: RequestInit) => {
		asked.push({
			path: url.replace(/^.*\/apps\/app/, ''),
			body: JSON.parse(String(init.body)) as (typeof asked)[number]['body']
		});
		const { status = 200, body } = answers.shift() ?? { status: 500, body: {} };
		return new Response(JSON.stringify(body), { status });
	}) as unknown as typeof fetch;
	return { sfu: new Sfu('app', 'secret', fetcher), asked };
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => void vi.restoreAllMocks());

describe('stopping tracks to a device', () => {
	// The answer in developers.cloudflare.com/realtime/sfu/observability/error-codes/#interpret-close-results
	it('counts a track that is already gone as stopped, and any other error as not', async () => {
		const { sfu } = sfuAnswering({
			body: {
				tracks: [
					{ mid: '0' },
					{ mid: '1', errorCode: 'close_track_error' },
					{ mid: '2', errorCode: 'internal_error' }
				]
			}
		});
		expect(await sfu.close('s', ['0', '1', '2'])).toEqual({ closed: ['0', '1'], failed: ['2'] });
	});

	it('counts a track the answer leaves out as not stopped', async () => {
		const { sfu } = sfuAnswering({ body: { tracks: [{ mid: '1' }] } });
		expect(await sfu.close('s', ['0', '1'])).toEqual({ closed: ['1'], failed: ['0'] });
	});
});

describe('stopping streams to the Transcriber', () => {
	it('asks for at most four a request', async () => {
		const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
		const all = (some: string[]) => ({
			body: { tracks: some.map((adapterId) => ({ adapterId })) }
		});
		const { sfu, asked } = sfuAnswering(all(ids.slice(0, 4)), all(ids.slice(4)));
		expect(await sfu.closeAdapters(ids)).toEqual({ closed: ids, failed: [] });
		expect(asked.map(({ body }) => body.tracks.map((t) => t.adapterId))).toEqual([
			['a', 'b', 'c', 'd'],
			['e', 'f']
		]);
	});

	it('goes on with the rest when one request fails', async () => {
		const { sfu } = sfuAnswering(
			{ status: 503, body: {} },
			{ body: { tracks: [{ adapterId: 'e' }] } }
		);
		expect(await sfu.closeAdapters(['a', 'b', 'c', 'd', 'e'])).toEqual({
			closed: ['e'],
			failed: ['a', 'b', 'c', 'd']
		});
	});
});
