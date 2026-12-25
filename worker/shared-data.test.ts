import { describe, expect, it } from 'vitest';
import type { FriendsResponse } from '../src/lib/core/protocol/friends/friends-protocol.ts';
import { contents, friendBook } from './friends/routes.ts';
import { remote, type DataAnswer, type DataBinding, type DataCall } from './shared-data.ts';
import { signedIn, testEnv } from './testing/client.ts';

interface Echo {
	say(word: string): Promise<string>;
	fail(): Promise<void>;
}

/** A data Worker that notes each time it is called. */
function binding(old = false) {
	const sent: number[] = [];
	const call = async ({ method, args }: DataCall) => {
		if (method === 'fail') throw new Error('Refused');
		return args[0];
	};
	const answerOne = async (request: DataCall): Promise<DataAnswer> => {
		try {
			return { ok: true, value: await call(request) };
		} catch (error) {
			return { ok: false, error };
		}
	};
	const data = {
		call(request: DataCall) {
			sent.push(1);
			return call(request);
		},
		callAll(requests: DataCall[]) {
			if (old) throw new TypeError('The RPC receiver does not implement the method "callAll".');
			sent.push(requests.length);
			return Promise.all(requests.map(answerOne));
		}
	} as unknown as DataBinding;
	return { data, sent };
}

describe('calls to the shared data Worker', () => {
	it('go together when they are made together, and answer each on its own', async () => {
		const { data, sent } = binding();
		const words = Array.from({ length: 100 }, (_, i) => `word ${i}`);
		const said = await Promise.all(
			words.map(async (word) => {
				const first = await remote<Echo>(data, 'user', word).say(word);
				return remote<Echo>(data, 'user', word).say(`${first} again`);
			})
		);
		expect(said).toEqual(words.map((word) => `${word} again`));
		expect(sent).toEqual([100, 100]);

		const [good, bad] = await Promise.allSettled([
			remote<Echo>(data, 'user', 'a').say('yes'),
			remote<Echo>(data, 'user', 'a').fail()
		]);
		expect(good).toEqual({ status: 'fulfilled', value: 'yes' });
		expect(bad).toMatchObject({ status: 'rejected', reason: { message: 'Refused' } });
	});

	it('go one at a time to a data Worker from before calls went together', async () => {
		const { data, sent } = binding(true);
		const said = await Promise.all(['a', 'b'].map((w) => remote<Echo>(data, 'user', w).say(w)));
		expect(said).toEqual(['a', 'b']);
		expect(sent).toEqual([1, 1]);
	});
});

describe('a long friends list', () => {
	// A request may call another Worker at most 32 times (Cloudflare's service binding limits).
	it('loads in a few calls, however many friends there are', async () => {
		const ann = await signedIn('ann-many@example.com', 'AnnMany');
		const others = await Promise.all(
			Array.from({ length: 12 }, (_, i) => signedIn(`many-${i}@example.com`, `Many${i}`))
		);
		const now = Date.now();
		for (const { id } of others) {
			await friendBook(testEnv, ann.id).befriend(id, now);
			await friendBook(testEnv, id).befriend(ann.id, now);
		}
		let calls = 0;
		const real = testEnv.DATA!;
		const DATA = {
			call: (request: DataCall) => (calls++, real.call(request)),
			callAll: (requests: DataCall[]) => (calls++, real.callAll(requests))
		} as unknown as DataBinding;
		const list: FriendsResponse = await contents({ ...testEnv, DATA }, ann.id);
		expect(list.friends).toHaveLength(12);
		expect(calls).toBeLessThan(12);
	});
});
