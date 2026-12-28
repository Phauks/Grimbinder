<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { messages } from './messages.svelte.ts';

	/**
	 * Opens the chat with one friend on the Messages page, from their row on Friends and their
	 * profile. Only friends can write to each other, so with nobody in `to` it stays in place,
	 * disabled.
	 */
	let { to, name }: { to: string | undefined; name: string } = $props();

	let busy = $state(false);

	async function open(): Promise<void> {
		if (!to || busy) return;
		busy = true;
		try {
			await messages.start([to]);
			await goto(resolve('/messages'));
		} catch (e) {
			toast(t('messages.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<IconButton
	icon="messages"
	label={t('voice.chat.messageTo', { name })}
	short={t('voice.chat.message')}
	disabled={!to || busy}
	onclick={() => void open()}
/>
