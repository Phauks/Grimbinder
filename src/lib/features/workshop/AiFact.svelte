<script lang="ts">
	import { answeredParts, aiUse, type AiPart, type AiUse } from '#lib/core/workshop/workshop-ai.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AiUseField from './AiUseField.svelte';
	import { stateAi } from './workshop-api.ts';
	import { aiText } from './workshop-text.ts';

	/**
	 * What an item says about AI, and who said so, on its page. Whoever works on it changes it
	 * without a new version (one from before Publish asked says nothing), and an admin corrects a
	 * false one after a report.
	 */
	interface Props {
		item: WorkshopItem;
		mayChange: boolean;
		onChanged: () => Promise<void>;
	}
	let { item, mayChange, onChanged }: Props = $props();

	let open = $state(false);
	let busy = $state(false);
	let use = $state<AiUse>();
	let made = $state<AiPart[]>([]);
	const parts = $derived(answeredParts(use, made));

	function change() {
		use = item.ai && aiUse(item.ai);
		made = item.ai?.parts ?? [];
		open = true;
	}

	async function save() {
		if (!parts || busy) return;
		busy = true;
		try {
			await stateAi(item.id, parts);
			await onChanged();
			open = false;
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<div class="fact" data-testid="workshop-ai">
	<span>
		{aiText(item.ai)}
		{#if item.ai}
			<span class="by">{t(item.ai.admin ? 'workshop.ai.byAdmin' : 'workshop.ai.byAuthor')}</span>
		{/if}
	</span>
	{#if mayChange}
		<IconButton icon="edit" label={t('workshop.ai.change')} onclick={change} />
	{/if}
</div>

<Dialog bind:open title={t('workshop.ai')}>
	<AiUseField bind:use bind:made />
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void save()}
			disabled={busy || !parts}
		/>
	{/snippet}
</Dialog>

<style>
	.fact {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.by {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
</style>
