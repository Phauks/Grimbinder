/**
 * The accounts signed in on this device (Trevor, 2026-12-23: "allow for multiple accounts to be
 * added at the same time, so users can swap between them"): who they are, switching, and signing
 * out of one or all. Loaded with the screens that do these; `account` says who is in use.
 */
import { signedOutOf } from '#lib/features/push/push-others.ts';
import { forgetPlaceOf } from '#lib/ui/storage-places.ts';
import { call } from './account-api.ts';
import type {
	DeviceAccount,
	DeviceAccounts,
	SessionInfo,
	SignOutRequest
} from '#lib/core/protocol/account/account-protocol.ts';
import { account } from './account.svelte.ts';

/** The server answers with who is in use after it. */
const endSessions = (which: SignOutRequest) =>
	call<SessionInfo>('/api/auth/sign-out', 'POST', which);

export const deviceAccounts = {
	/** The one in use first. */
	async list(): Promise<DeviceAccount[]> {
		const { accounts } = await call<DeviceAccounts>('/api/auth/accounts');
		account.others = accounts.filter((one) => !one.inUse).length;
		return accounts;
	},
	/** Puts another account signed in here in use. */
	async switchTo(id: string): Promise<void> {
		account.changed(await call<SessionInfo>('/api/auth/switch', 'POST', { id }));
	},
	/** Signs out of the account in use, moving to the next one here, or of another (`id`). */
	async signOut(id = account.user?.id): Promise<void> {
		const info = await endSessions({ id });
		if (id) signedOutOf(id);
		account.changed({ ...info, others: Math.max(0, account.others - 1) });
	},
	async signOutOfAll(): Promise<void> {
		const here = await this.list();
		const info = await endSessions({ all: true });
		for (const { id } of here) signedOutOf(id);
		account.changed({ ...info, others: 0 });
	},
	/** After the account in use was deleted: what this device kept for it goes too. */
	async forget(): Promise<void> {
		const { user, delivery = 'unavailable' } = account;
		if (user) signedOutOf(user.id);
		const place = user && forgetPlaceOf(user.id);
		account.changed({ user: null, delivery });
		if (place) {
			const { clearPlace } = await import('#lib/features/settings/data/device-data.ts');
			await clearPlace(place);
		}
	}
};
