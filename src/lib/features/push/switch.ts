/**
 * What turning each notification switch does, in one place: the switch where its feature is and
 * the same one on Settings > Notifications run these.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import type { AccountPush } from '#lib/features/friends/invite-push.svelte.ts';
import { invitePush, rulingPush } from '#lib/features/friends/invite-push.svelte.ts';
import type { RoomPush } from '#lib/features/room/call-town-push.svelte.ts';
import { letGoOfGames } from '#lib/features/schedule/schedule-api.ts';

/** Back to town, or a slow game's news: this device's, with no account. */
export async function switchRoomPush(push: RoomPush, on: boolean): Promise<void> {
	if (!on) await push.turnOff();
	else if (!(await push.turnOn()) && !push.blocked) toast(t('settings.callTownPushFailed'));
}

export async function switchInvitePush(on: boolean): Promise<void> {
	if (!on) {
		await invitePush.turnOff();
		// Scheduled games' news came here because invites did.
		await letGoOfGames().catch(() => {});
	} else if (!(await invitePush.turnOn()) && !invitePush.blocked)
		toast(t('friends.invitePush.failed'));
}

export async function switchRulingPush(on: boolean): Promise<void> {
	if (!on) await rulingPush.turnOff();
	else if (!(await rulingPush.turnOn()) && !rulingPush.blocked)
		toast(t('rulings.who.notifyFailed'));
}

/**
 * One of several choices the account keeps (a group's new games, a chat's new messages): on, this
 * device gets that kind of notification too; the last one turned off lets the device go.
 */
export async function switchChoice(
	push: AccountPush,
	on: boolean,
	save: (on: boolean) => Promise<void>,
	/** Whether any is still chosen, once saved. */
	wanted: () => boolean
): Promise<void> {
	try {
		if (on && !push.on && !(await push.turnOn())) {
			if (!push.blocked) toast(t('friends.pushFailed'));
			return;
		}
		await save(on);
		if (!on && !wanted()) await push.turnOff();
	} catch (e) {
		toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
	}
}
