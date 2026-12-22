import { describe, expect, it, vi } from 'vitest';
import { Sfu } from './realtime-sfu.ts';

function response(tracks: { mid?: string; adapterId?: string; errorCode?: string }[]) {
	return new Response(JSON.stringify({ tracks }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
}

describe('SFU close result handling', () => {
	it('reports successful and failed track closes independently', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
			response([{ mid: 'a' }, { mid: 'b', errorCode: 'track_not_found' }])
		);
		const sfu = new Sfu('app', 'secret', fetcher);

		await expect(sfu.close('session', ['a', 'b'])).resolves.toEqual({
			closed: ['a'],
			failed: ['b']
		});
	});

	it('treats an already-closed track as successful cleanup', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
			response([{ mid: 'a', errorCode: 'close_track_error' }, { mid: 'b' }])
		);
		const sfu = new Sfu('app', 'secret', fetcher);

		await expect(sfu.close('session', ['a', 'b'])).resolves.toEqual({
			closed: ['a', 'b'],
			failed: []
		});
	});

	it('treats a missing per-track result as a failure', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response([{ mid: 'a' }]));
		const sfu = new Sfu('app', 'secret', fetcher);

		await expect(sfu.close('session', ['a', 'b'])).resolves.toEqual({
			closed: ['a'],
			failed: ['b']
		});
	});

	it('closes adapters in batches of four and aggregates individual outcomes', async () => {
		const fetcher = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(response([{ adapterId: 'a' }, { adapterId: 'b' }]))
			.mockResolvedValueOnce(response([{ adapterId: 'e' }]));
		const sfu = new Sfu('app', 'secret', fetcher);

		await expect(sfu.closeAdapters(['a', 'b', 'c', 'd', 'e'])).resolves.toEqual({
			closed: ['a', 'b', 'e'],
			failed: ['c', 'd']
		});
		expect(fetcher).toHaveBeenCalledTimes(2);
		const firstBody = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
		const secondBody = JSON.parse(String(fetcher.mock.calls[1][1]?.body));
		expect(firstBody.tracks).toHaveLength(4);
		expect(secondBody.tracks).toHaveLength(1);
	});

	it('retains every adapter in a batch when its request fails', async () => {
		const fetcher = vi
			.fn<typeof fetch>()
			.mockRejectedValueOnce(new Error('network failure'))
			.mockResolvedValueOnce(response([{ adapterId: 'e' }]));
		const sfu = new Sfu('app', 'secret', fetcher);

		await expect(sfu.closeAdapters(['a', 'b', 'c', 'd', 'e'])).resolves.toEqual({
			closed: ['e'],
			failed: ['a', 'b', 'c', 'd']
		});
	});
});
