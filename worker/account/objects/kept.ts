/** Everything an account keeps but its documents and files, for "Download my data". */
import type { KeptSubscription } from '../../../src/lib/core/payments/subscriptions.ts';
import type { AccountKey } from '../../../src/lib/features/account/account-keys.ts';
import type {
	AccountUser,
	DeviceSession
} from '../../../src/lib/features/account/account-protocol.ts';
import type { OldName } from './old-names.ts';

export interface AccountKept {
	user: AccountUser | undefined;
	privacy: { version: string; acceptedAt: number } | undefined;
	sessions: Omit<DeviceSession, 'current'>[];
	subscriptions: KeptSubscription[];
	adultConfirmedAt: number | undefined;
	apiKeys: AccountKey[];
	oldUsernames: OldName[];
	helperAsks: { month: string; asked: number } | undefined;
}

/** The sessions without which one asks, which isn't stored. */
export const storedSessions = (sessions: readonly DeviceSession[]): AccountKept['sessions'] =>
	sessions.map(({ current, ...stored }) => {
		void current;
		return stored;
	});

/** When they said they are an adult, if they did. */
export const adultConfirmedAt = (sql: SqlStorage): number | undefined =>
	sql.exec<{ at: number }>('SELECT confirmed_at AS at FROM adult').toArray()[0]?.at;
