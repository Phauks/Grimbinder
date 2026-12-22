import { describe, expect, it } from 'vitest';
import DataService from './data-service.ts';
import type { DataCall } from './shared-data.ts';
import { signedIn, testEnv } from './testing/client.ts';

/**
 * What the app Worker's `DATA` binding runs, called here without the binding: over it, Vitest
 * also reports each refusal as an error of its own.
 */
const call = (kind: string, key: string, method: string) =>
	DataService.prototype.call.call(
		{ env: testEnv } as unknown as DataService,
		{
			kind,
			key,
			method,
			args: []
		} as unknown as DataCall
	);

describe('the shared data Worker', () => {
	it("runs its objects' own methods", async () => {
		const { id } = await signedIn('data@example.com');
		expect(await call('user', id, 'profile')).toMatchObject({ email: 'data@example.com' });
	});

	it("runs nothing else: not the runtime's methods, not what every object has", async () => {
		const { id } = await signedIn('safe@example.com');
		for (const [kind, method] of [
			['user', 'alarm'],
			['user', 'fetch'],
			['user', 'constructor'],
			['user', 'toString'],
			['user', '__proto__'],
			['reports', 'nonsense'],
			['nonsense', 'profile']
		]) {
			await expect(call(kind, id, method), `${kind}.${method}`).rejects.toThrow(/No shared method/);
		}
		expect(await call('user', id, 'profile')).toMatchObject({ email: 'safe@example.com' });
	});
});
