<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { roomHost } from './host.svelte.ts';
	import { roomNow } from './room-now.svelte.ts';

	/**
	 * Close room, in the Session of a room with no Storyteller's board (Trevor, 2026-12-24:
	 * "Needs to be a way to close a room from session"): the Room and every party game, on the
	 * device that runs it. Asks first, sends everyone out and goes to Home.
	 */
	interface Props {
		text: string;
		/** They said yes. */
		onClosed?: () => void;
	}
	let { text, onClosed }: Props = $props();
	const host = roomHost();
	let asking = $state(false);
</script>

<ActionRow
	icon="close"
	label={t('room.lobby.close')}
	danger
	disabled={!host.code}
	onclick={() => (asking = true)}
/>
<ConfirmDialog
	bind:open={asking}
	title={t('room.lobby.closeTitle')}
	description={text}
	danger
	onConfirm={() => {
		onClosed?.();
		roomNow.end();
		// Off the room's screen first, which would show this device out of it like the others.
		void goto(resolve('/')).finally(() => host.close());
	}}
/>
