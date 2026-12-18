<script lang="ts">
	import { onMount } from 'svelte';
	import { groupPush } from '#lib/features/friends/invite-push.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { GroupSummary } from './groups-protocol.ts';
	import { groups } from './groups.svelte.ts';

	/**
	 * "Notify me of new games" on a group's page (plan M119; Trevor, 2026-12-18: members "can get
	 * notifications about games being hosted"): each member's own, per group, off until they turn
	 * it on, so nobody is sent anything they didn't ask for (Trevor, 2026-10-31: not spammy). On,
	 * this device gets the account's group notifications too; the last group turned off lets the
	 * device go. Off and disabled where the browser can't (iOS outside the Home Screen app).
	 */
	let { group }: { group: GroupSummary } = $props();

	/**
	 * The switch moves at once and stays enabled while it saves, as Friends can join does (no
	 * dimmed flash, Trevor 2026-11-15); a failed save puts it back.
	 */
	let moved = $state<boolean>();

	onMount(() => void groupPush.refresh());

	async function change(on: boolean): Promise<void> {
		moved = on;
		try {
			if (on && !groupPush.on && !(await groupPush.turnOn())) {
				if (!groupPush.blocked) toast(t('groups.notifyFailed'));
				return;
			}
			await groups.notify(group.code, on);
			const still = groups.data?.some((other) => other.notify);
			if (!on && !still) await groupPush.turnOff();
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			moved = undefined;
		}
	}
</script>

<Toggle
	label={t('groups.notify')}
	checked={moved ?? (!!group.notify && groupPush.on)}
	disabled={!!groupPush.blocked}
	onChange={(on) => void change(on)}
/>
