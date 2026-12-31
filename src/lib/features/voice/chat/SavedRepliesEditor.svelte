<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import { cleanSavedReplies, MAX_SAVED_REPLIES, MAX_SAVED_REPLY } from '#lib/ui/saved-replies.ts';

	/** Changes the Storyteller's saved replies (SavedReplies.svelte); nothing is kept until Confirm. */
	interface Props {
		open?: boolean;
		replies: readonly string[];
		onSave: (replies: string[]) => void;
	}
	let { open = $bindable(false), replies, onSave }: Props = $props();

	let draft = $state<string[]>([]);
	// Each opening starts from the list as it is, not from what was typed and cancelled.
	$effect.pre(() => {
		if (open) draft = untrack(() => [...replies]);
	});

	function confirm(): void {
		onSave(cleanSavedReplies(draft));
		open = false;
	}
</script>

<BottomSheet bind:open title={t('voice.chat.saved')}>
	<TextListField
		label={t('voice.chat.saved')}
		hideLabel
		values={draft}
		maxlength={MAX_SAVED_REPLY}
		max={MAX_SAVED_REPLIES}
		onChange={(values) => (draft = values)}
		rowLabel={(number) => t('voice.chat.saved.one', { number })}
		removeLabel={(number) => t('voice.chat.saved.remove', { number })}
		addLabel={t('voice.chat.saved.add')}
		testid="saved-replies-editor"
	/>
	<ModalActions onCancel={() => (open = false)} onConfirm={confirm} />
</BottomSheet>
