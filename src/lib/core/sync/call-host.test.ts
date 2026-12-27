import { describe, expect, it } from 'vitest';
import program from '../../../../programs/call-host/app/tauri.conf.json';
import { MAX_SAYS, parseCallHostSays, PROGRAM_VERSION } from './call-host.ts';

const says = (said: unknown) => parseCallHostSays(JSON.stringify(said));

describe('what the program on the host computer says', () => {
	it('is a beat or an answer', () => {
		expect(says({ type: 'beat' })).toEqual({ type: 'beat' });
		expect(says({ type: 'answer', id: 3, status: 201, body: { sessionId: 'a' } })).toEqual({
			type: 'answer',
			id: 3,
			status: 201,
			body: { sessionId: 'a' }
		});
	});

	it('is dropped when it is neither', () => {
		for (const said of [null, 1, 'beat', {}, { type: 'town' }, { type: 'answer', id: 'a' }])
			expect(says(said)).toBeNull();
		expect(parseCallHostSays('{')).toBeNull();
		expect(says({ type: 'answer', id: 1, status: 200, body: 'x'.repeat(MAX_SAYS) })).toBeNull();
	});

	it('is how many people are on its own network, as a number', () => {
		expect(says({ type: 'near', count: 4 })).toEqual({ type: 'near', count: 4 });
		for (const count of [-1, 1.5, '4', undefined]) expect(says({ type: 'near', count })).toBeNull();
	});

	it('is a failure when its status is one no answer with a body can have', () => {
		for (const status of [undefined, 'ok', 101, 204, 304, 700])
			expect(says({ type: 'answer', id: 1, status })).toMatchObject({ status: 502, body: {} });
	});
});

describe('the program the site gives out', () => {
	it('has the version the Downloads page shows', () => {
		expect(PROGRAM_VERSION).toBe(program.version);
	});
});
