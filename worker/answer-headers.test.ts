import { describe, expect, it } from 'vitest';
import { foreignSocket, withAnswerHeaders } from './answer-headers.ts';
import { SELF } from 'cloudflare:test';

describe('withAnswerHeaders', () => {
	it('is on every answer of the API, found or not', async () => {
		for (const path of ['/api/health', '/api/nothing-here', '/api/auth/session']) {
			const answer = await SELF.fetch(`https://app.test${path}`);
			expect(answer.headers.get('X-Content-Type-Options'), path).toBe('nosniff');
			expect(answer.headers.get('Strict-Transport-Security'), path).toContain('max-age=31536000');
			expect(answer.headers.get('Content-Security-Policy'), path).toBe("frame-ancestors 'self'");
			await answer.body?.cancel();
		}
	});

	it('keeps what a route set, its status and its body', async () => {
		const answer = withAnswerHeaders(
			new Response('<p>é</p>', {
				status: 404,
				headers: { 'Content-Type': 'text/html', 'Referrer-Policy': 'no-referrer' }
			})
		);
		expect(answer.status).toBe(404);
		expect(answer.headers.get('Referrer-Policy')).toBe('no-referrer');
		expect(answer.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
		expect(await answer.text()).toBe('<p>é</p>');
		expect(withAnswerHeaders(new Response(null, { status: 204 })).status).toBe(204);
	});
});

describe('foreignSocket', () => {
	const url = new URL('https://app.test/api/room/123456');
	const socket = (origin?: string) =>
		new Request(url, { headers: { Upgrade: 'websocket', ...(origin && { Origin: origin }) } });

	it("is one another site's page opens, not ours or a server's", () => {
		expect(foreignSocket(socket('https://elsewhere.test'), url)).toBe(true);
		expect(foreignSocket(socket('null'), url)).toBe(true);
		expect(foreignSocket(socket('https://app.test'), url)).toBe(false);
		expect(foreignSocket(socket(), url)).toBe(false);
	});

	it('is only about sockets', async () => {
		const plain = new Request(url, { headers: { Origin: 'https://elsewhere.test' } });
		expect(foreignSocket(plain, url)).toBe(false);
		const answer = await SELF.fetch(socket('https://elsewhere.test'));
		expect(answer.status).toBe(403);
		await answer.body?.cancel();
	});
});
