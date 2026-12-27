/** Everything an account keeps but its documents and files, for "Download my data". */
import type { KeptSubscription } from '../../../src/lib/core/payments/subscriptions.ts';
import type { TrialYes } from '../../../src/lib/core/payments/trials.ts';
import type { KeptGift } from '../../../src/lib/core/payments/gifts.ts';
import type { PlanPerson } from '../../../src/lib/core/payments/shared-plan.ts';
import type { AccountKey } from '../../../src/lib/core/protocol/account/account-keys.ts';
import type {
	AccountUser,
	DeviceSession
} from '../../../src/lib/core/protocol/account/account-protocol.ts';
import { adultSince } from './user-tables.ts';
import { giftsGiven, giftsReceived } from './gifts.ts';
import { readHelperAsks } from './helper-asks.ts';
import { oldNames, type OldName } from './old-names.ts';
import { onPlans, planPeople, type OnPlan } from './plan-people.ts';
import { promoGiftsKept } from './promo-gifts.ts';
import { readSubscriptions, readTrialYes } from './subscriptions.ts';
import { exportedVotes } from './votes.ts';

export interface AccountKept {
	user: AccountUser | undefined;
	privacy: { version: string; acceptedAt: number } | undefined;
	sessions: Omit<DeviceSession, 'current'>[];
	subscriptions: KeptSubscription[];
	trialAgreed: TrialYes | undefined;
	gifts: { given: KeptGift[]; received: ReturnType<typeof giftsReceived> };
	/** The Pro and space codes gave it. */
	fromCodes: ReturnType<typeof promoGiftsKept>;
	planPeople: PlanPerson[];
	/** The friends' plans it is on, by the account that pays. */
	onPlans: OnPlan[];
	adultConfirmedAt: number | undefined;
	apiKeys: AccountKey[];
	oldUsernames: OldName[];
	/** The links of its pictures online for Tabletop Simulator. */
	tablePictures: string[];
	helperAsks: { month: string; asked: number } | undefined;
	storytellerRatings: ReturnType<typeof exportedVotes>;
}

/** The sessions without which one asks, which isn't stored. */
export const storedSessions = (sessions: readonly DeviceSession[]): AccountKept['sessions'] =>
	sessions.map(({ current, ...stored }) => {
		void current;
		return stored;
	});

/** What its tables hold as they are. */
export const storedRows = (sql: SqlStorage, now: number) =>
	({
		subscriptions: readSubscriptions(sql),
		trialAgreed: readTrialYes(sql),
		gifts: { given: giftsGiven(sql), received: giftsReceived(sql) },
		fromCodes: promoGiftsKept(sql),
		planPeople: planPeople(sql).people,
		onPlans: onPlans(sql),
		adultConfirmedAt: adultSince(sql),
		oldUsernames: oldNames(sql, now),
		helperAsks: readHelperAsks(sql),
		storytellerRatings: exportedVotes(sql, now)
	}) satisfies Partial<AccountKept>;
