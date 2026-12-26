/**
 * This device's side of account sync across page loads: each `open()` is the app opened again on
 * the same device, with a small stand-in for the account that saves a change only on its newest
 * revision, as the server does.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountApiError, accountApi } from '../account-api.ts';
import type {
	ProfileDoc,
	SyncRequest,
	SyncResponse
} from '#lib/core/protocol/account/account-protocol.ts';
import { account } from '../account.svelte.ts';
import { accountSync } from './sync.svelte.ts';

vi.mock('../signed-in.ts', () => ({}));

let userId: string;
let docs: Map<string, ProfileDoc>;
/** The account saves the next change, but its answer never reaches the device. */
let loseAnswer = false;

function answer({ changes }: SyncRequest): SyncResponse {
	const results = changes.map(({ kind, id, baseRev, body, deleted }) => {
		const have = docs.get(id);
		if (have && baseRev !== have.rev) return { kind, id, status: 'conflict' as const, doc: have };
		const doc: ProfileDoc = {
			kind,
			id,
			rev: baseRev + 1,
			updatedAt: Date.now(),
			deleted: deleted === true,
			...(deleted ? {} : { body })
		};
		docs.set(id, doc);
		return { kind, id, status: 'saved' as const, doc };
	});
	return { results, changes: [], cursor: docs.size, more: false };
}

type Session = Parameters<typeof account.signedIn>[0];

/** Forgets what is in memory, as closing the page does, and reads what the device keeps. */
async function open(): Promise<void> {
	account.signedIn({} as Session);
	account.signedIn({ user: { id: userId } } as Session);
	await accountSync.syncNow();
}

beforeEach(() => {
	userId = crypto.randomUUID();
	docs = new Map();
	loseAnswer = false;
	// A device nobody signed in on yet.
	localStorage.removeItem('grim-games:slots:v1');
	accountSync.register('game');
	vi.spyOn(accountApi, 'sync').mockImplementation(async (request) => {
		const response = structuredClone(answer(structuredClone(request)));
		if (loseAnswer && request.changes.length > 0) {
			loseAnswer = false;
			throw new AccountApiError('offline', 0);
		}
		return response;
	});
});
afterEach(() => vi.restoreAllMocks());

const bodies = () => [...docs.values()].map((doc) => doc.body);

it('does not take its own save for another device’s when the page was left as it was saved', async () => {
	await open();
	await accountSync.save('game', 'a', { turn: 1 }, 0);
	await accountSync.syncNow();
	expect(docs.get('a')?.rev).toBe(1);

	// The page closed before the game's record had the revision, so its next change names none.
	await open();
	await accountSync.save('game', 'a', { turn: 2 }, 0);
	await accountSync.syncNow();
	expect(bodies()).toEqual([{ turn: 2 }]);
});

it('does not take its own save for another device’s when the answer never came', async () => {
	await open();
	loseAnswer = true;
	await accountSync.save('game', 'a', { turn: 1 }, 0);
	await accountSync.syncNow();
	expect(accountSync.status).toBe('offline');
	expect(bodies()).toEqual([{ turn: 1 }]);

	await open();
	await accountSync.save('game', 'a', { turn: 2 }, 0);
	await accountSync.save('game', 'a', { turn: 3 }, 0);
	await accountSync.syncNow();
	expect(bodies()).toEqual([{ turn: 3 }]);
});

it('still keeps both when another device saved meanwhile', async () => {
	await open();
	await accountSync.save('game', 'a', { turn: 1 }, 0);
	await accountSync.syncNow();
	docs.set('a', { ...docs.get('a')!, rev: 2, body: { turn: 'theirs' } });

	await open();
	await accountSync.save('game', 'a', { turn: 2 }, 0);
	await accountSync.syncNow();
	expect(bodies()).toEqual([{ turn: 'theirs' }, { turn: 2 }]);
});
