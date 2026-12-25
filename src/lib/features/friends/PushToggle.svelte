<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { pushBlockedNote } from '#lib/features/push/blocked-note.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { AccountPush } from './invite-push.svelte.ts';

	/**
	 * Notifications for one of several things, each its own choice on the account: a group's new
	 * games, a chat's new messages. Off until turned on (Trevor, 2026-10-31: not spammy). On, this
	 * device gets that kind of notification too; the last one turned off lets the device go. Off
	 * and disabled where the browser can't (iOS outside the Home Screen app), saying why.
	 */
	interface Props {
		label: string;
		push: AccountPush;
		/** The account's choice for this one. */
		chosen: boolean;
		save: (on: boolean) => Promise<void>;
		/** Whether any is still chosen, once saved. */
		wanted: () => boolean;
	}
	let { label, push, chosen, save, wanted }: Props = $props();

	/**
	 * The switch moves at once and stays enabled while it saves, as Friends can join does (no
	 * dimmed flash, Trevor 2026-11-15); a failed save puts it back.
	 */
	let moved = $state<boolean>();

	onMount(() => void push.refresh());

	async function change(on: boolean): Promise<void> {
		moved = on;
		try {
			if (on && !push.on && !(await push.turnOn())) {
				if (!push.blocked) toast(t('friends.pushFailed'));
				return;
			}
			await save(on);
			if (!on && !wanted()) await push.turnOff();
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			moved = undefined;
		}
	}
</script>

<Toggle
	{label}
	checked={moved ?? (chosen && push.on)}
	disabled={!!push.blocked}
	note={pushBlockedNote(push.blocked)}
	onChange={(on) => void change(on)}
/>
