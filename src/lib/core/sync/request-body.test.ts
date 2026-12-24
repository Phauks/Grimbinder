import { describe, expect, it } from 'vitest';
import { readCappedJson, readCappedText } from './request-body.ts';

/** A POST whose body arrives in `parts`, with no Content-Length, as a streamed upload does. */
function streamed(parts: string[]): Request {
	const encoder = new TextEncoder();
	let pulled = 0;
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			if (pulled < parts.length) controller.enqueue(encoder.encode(parts[pulled++]));
			else controller.close();
		}
	});
	return new Request('https://example.test/api', {
		method: 'POST',
		body,
		duplex: 'half'
	} as RequestInit);
}

describe('readCappedText', () => {
	it('reads a body within the limit, whole characters across chunks', async () => {
		const request = new Request('https://example.test/api', { method: 'POST', body: '{"a":"é"}' });
		expect(await readCappedText(request, 100)).toBe('{"a":"é"}');
		expect(await readCappedText(streamed(['{"a":', '"b"}']), 100)).toBe('{"a":"b"}');
	});

	it('refuses a body whose Content-Length is over the limit without reading it', async () => {
		const request = new Request('https://example.test/api', {
			method: 'POST',
			body: 'x'.repeat(50),
			headers: { 'Content-Length': '50' }
		});
		expect(await readCappedText(request, 10)).toBeUndefined();
		expect(request.bodyUsed).toBe(false);
	});

	it('stops reading a streamed body once it passes the limit', async () => {
		const parts = ['x'.repeat(8), 'x'.repeat(8), 'x'.repeat(8)];
		expect(await readCappedText(streamed(parts), 12)).toBeUndefined();
	});

	it('is empty for a request with no body', async () => {
		expect(await readCappedText(new Request('https://example.test/api'), 10)).toBe('');
	});
});

describe('readCappedJson', () => {
	it('reads JSON within the limit, and nothing else', async () => {
		expect(await readCappedJson(streamed(['{"a":', '1}']), 100)).toEqual({ a: 1 });
		expect(await readCappedJson(streamed(['{"a":']), 100)).toBeUndefined();
		expect(await readCappedJson(streamed(['"', 'a'.repeat(200), '"']), 100)).toBeUndefined();
	});
});
