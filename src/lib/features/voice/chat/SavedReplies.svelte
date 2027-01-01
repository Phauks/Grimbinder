<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { withSavedReply } from '#lib/ui/saved-replies.ts';

	/**
	 * The Storyteller's saved replies over the field of a private chat (plan M233, Trevor
	 * 2026-12-31). Pressing one puts it in the field, to change or send; the pencil edits the list.
	 */
	interface Props {
		/** What the chat's field holds. */
		value: string;
		/** Nothing can be written now, or an earlier message is being changed. */
		disabled: boolean;
		/** A reply went into the field. */
		onPick: () => void;
	}
	let { value = $bindable(), disabled, onPick }: Props = $props();

	/** The app's own five until the Storyteller changes them, in the language on screen. */
	const replies = $derived(
		preferences.current.savedReplies ?? [
			t('voice.chat.saved.who'),
			t('voice.chat.saved.nothing'),
			t('voice.chat.saved.yes'),
			t('voice.chat.saved.no'),
			t('voice.chat.saved.night')
		]
	);
	let editing = $state(false);

	function pick(reply: string): void {
		value = withSavedReply(value, reply, replies);
		onPick();
	}
</script>

<div
	class="saved"
	role="group"
	aria-label={t('voice.chat.saved')}
	data-testid="saved-replies"
	{@attach moreGlow}
>
	{#each replies as reply (reply)}
		<!-- As Send does, a press leaves the focus where it is, and a phone's keyboard with it. -->
		<Chip {disabled} onmousedown={(event) => event.preventDefault()} onclick={() => pick(reply)}
			>{reply}</Chip
		>
	{/each}
	<IconButton icon="edit" label={t('voice.chat.saved.edit')} onclick={() => (editing = true)} />
</div>

<LazyDialog
	load={() => import('./SavedRepliesEditor.svelte')}
	bind:open={editing}
	{replies}
	onSave={(savedReplies) => preferences.update({ savedReplies })}
/>

<style>
	.saved {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		/* Three rows, then it scrolls, so a long list leaves the messages their room. */
		max-block-size: calc(3 * var(--tap-target) + 2 * var(--space-1));
		overflow-y: auto;
	}
	/* One row over a phone's keyboard, or in any chat as short. */
	@container chat-thread (block-size < 24rem) {
		.saved {
			max-block-size: var(--tap-target);
		}
	}
</style>
