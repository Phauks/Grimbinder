import { describe, expect, it, vi } from 'vitest';
import type { FoundSubscription, PaymentProvider } from './payment-provider.ts';
import {
	currentSubscriptions,
	endAll,
	ofProviders,
	pays,
	refresh,
	RENEWAL_GRACE_MS,
	stopRenewing,
	type KeptSubscription,
	type SubscriptionStore
} from './subscriptions.ts';

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function kept(over: Partial<KeptSubscription> = {}): KeptSubscription {
	return {
		provider: 'one',
		id: 's1',
		plan: 'monthly',
		state: 'active',
		paidUntil: NOW + DAY,
		trial: false,
		cancels: false,
		coversFees: false,
		customerId: undefined,
		...over
	};
}

/** A provider that has `found`, and does what it is told. */
function provider(found: Partial<FoundSubscription> | undefined, id = 'one') {
	const now = found && { ...kept(), accountId: 'me', ...found };
	return {
		id,
		plans: [],
		offers: vi.fn(),
		checkout: vi.fn(),
		coverFees: vi.fn(),
		readNotice: vi.fn(),
		giftOffers: vi.fn(),
		checkoutGift: vi.fn(),
		findGift: vi.fn(),
		cardOf: vi.fn(),
		lastPayment: vi.fn(),
		subscriptionOf: vi.fn(),
		refund: vi.fn(),
		find: vi.fn(async () => now && { ...now }),
		cancel: vi.fn(async (_id: string, when: string) => {
			if (!now) return;
			now.cancels = true;
			if (when === 'now') now.state = 'ended';
		})
	} satisfies PaymentProvider;
}

function store(rows: KeptSubscription[], exists = true): SubscriptionStore {
	return {
		subscriptions: async () => rows,
		keepSubscription: async (next) => {
			if (!exists) return false;
			rows = [...rows.filter(({ id }) => id !== next.id), next];
			return true;
		}
	};
}

describe('what pays for the account', () => {
	it.each([
		['active', kept(), true],
		['late, while the card is tried again', kept({ state: 'late' }), true],
		['not paid yet', kept({ state: 'waiting' }), false],
		['ended', kept({ state: 'ended' }), false],
		['a renewal that hasn’t reached us', kept({ paidUntil: NOW - DAY }), true],
		['a renewal that never came', kept({ paidUntil: NOW - RENEWAL_GRACE_MS }), false],
		['cancelled, with time left', kept({ cancels: true }), true],
		['cancelled, and out of time', kept({ cancels: true, paidUntil: NOW }), false]
	])('%s', (_name, subscription, expected) => {
		expect(pays(subscription, NOW)).toBe(expected);
	});

	it('leaves out a provider this server doesn’t run, such as a sandbox', () => {
		const rows = [kept(), kept({ provider: 'one-test', id: 's2' })];
		expect(ofProviders(rows, [provider({})]).map(({ id }) => id)).toEqual(['s1']);
	});
});

describe('hearing that a subscription changed', () => {
	it('keeps what the provider has now, with its account', async () => {
		const mine = store([]);
		const storeOf = vi.fn(() => mine);
		await refresh(provider({ state: 'late' }), 's1', storeOf);
		expect(storeOf).toHaveBeenCalledWith('me');
		expect(await mine.subscriptions()).toEqual([kept({ state: 'late' })]);
	});

	it('leaves alone what isn’t ours, or is gone', async () => {
		const storeOf = vi.fn();
		const foreign = provider({ accountId: undefined });
		await refresh(foreign, 's1', storeOf);
		await refresh(provider(undefined), 's1', storeOf);
		expect(storeOf).not.toHaveBeenCalled();
		expect(foreign.cancel).not.toHaveBeenCalled();
	});

	it('ends one paid for after its account was deleted, once', async () => {
		const from = provider({});
		await refresh(from, 's1', () => store([], false));
		await refresh(from, 's1', () => store([], false));
		expect(from.cancel.mock.calls).toEqual([['s1', 'now']]);
	});
});

describe('the account’s subscriptions', () => {
	it('asks the provider again only once the paid time has run out', async () => {
		const from = provider({ paidUntil: NOW + 30 * DAY });
		await currentSubscriptions([from], store([kept()]), NOW);
		expect(from.find).not.toHaveBeenCalled();
		const renewed = await currentSubscriptions(
			[from],
			store([kept({ paidUntil: NOW - DAY })]),
			NOW
		);
		expect(renewed[0].paidUntil).toBe(NOW + 30 * DAY);
	});

	it('stops renewing at each one’s own provider, and skips those already stopping', async () => {
		const old = provider({ id: 's2' }, 'two');
		const current = provider({});
		const mine = store([
			kept(),
			kept({ provider: 'two', id: 's2' }),
			kept({ id: 's3', cancels: true }),
			kept({ id: 's4', state: 'ended' }),
			kept({ id: 's5', state: 'waiting' })
		]);
		await stopRenewing([current, old], mine);
		expect(current.cancel.mock.calls).toEqual([
			['s1', 'period-end'],
			['s5', 'now']
		]);
		expect(old.cancel.mock.calls).toEqual([['s2', 'period-end']]);
	});
});

describe('before an account is deleted', () => {
	it('ends every subscription at once', async () => {
		const from = provider({});
		await endAll([from], store([kept(), kept({ id: 's2', state: 'ended' })]));
		expect(from.cancel.mock.calls).toEqual([['s1', 'now']]);
	});

	it('fails when a real one can’t be ended, but not over a sandbox’s', async () => {
		const from = provider({});
		from.cancel.mockRejectedValue(new Error('down'));
		await expect(endAll([from], store([kept()]))).rejects.toThrow('down');
		await expect(endAll([], store([kept()]))).rejects.toThrow('No one to cancel s1 with');
		await expect(endAll([], store([kept({ provider: 'one-test' })]))).resolves.toBeUndefined();
	});
});
