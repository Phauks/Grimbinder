<script lang="ts">
	import { untrack } from 'svelte';
	import { MAX_POST_TEXT } from '#lib/core/forum/forum.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { keepReply, keptReply } from './forum-words.ts';

	/** A reply under someone's reply, or a change to one's own; mount it only while open. */
	interface Props {
		open: boolean;
		title: string;
		start?: string;
		/** Where a reply not sent yet is kept (`replyPlace`); none for a change to one. */
		place?: string;
		confirmLabel?: string;
		busy: boolean;
		/** Sends it; true once it is written. */
		onSend: (text: string) => Promise<boolean>;
	}
	let {
		open = $bindable(),
		title,
		start = '',
		place,
		confirmLabel,
		busy,
		onSend
	}: Props = $props();

	let text = $state(untrack(() => (place ? keptReply(place) : start)));
	$effect(() => {
		if (place) keepReply(place, text);
	});
	const ok = $derived(!busy && text.trim() !== '');

	async function send() {
		if (!ok || !(await onSend(text.trim()))) return;
		if (place) text = '';
		open = false;
	}
</script>

<Dialog bind:open {title}>
	<TextField
		label={t('forum.yourReply')}
		bind:value={text}
		multiline
		rows={5}
		maxlength={MAX_POST_TEXT}
	/>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void send()}
			disabled={!ok}
			{confirmLabel}
		/>
	{/snippet}
</Dialog>
