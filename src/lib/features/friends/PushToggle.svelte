<script lang="ts">
	import { onMount } from 'svelte';
	import { pushBlockedNote } from '#lib/features/push/blocked-note.ts';
	import { switchChoice } from '#lib/features/push/switch.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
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
		await switchChoice(push, on, save, wanted);
		moved = undefined;
	}
</script>

<Toggle
	{label}
	checked={moved ?? (chosen && push.on)}
	disabled={!!push.blocked}
	note={pushBlockedNote(push.blocked)}
	onChange={(on) => void change(on)}
/>
