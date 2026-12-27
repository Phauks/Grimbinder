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
import type { giftsReceived } from './gifts.ts';
import type { OldName } from './old-names.ts';
import type { OnPlan } from './plan-people.ts';
import type { promoGiftsKept } from './promo-gifts.ts';
import type { exportedVotes } from './votes.ts';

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
