<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import { callSettings } from '../call-settings.svelte.ts';
	import { captionsModel } from './captions-model.svelte.ts';
	import { DOWNLOAD_MB } from './model-files.ts';

	/**
	 * What captions need on this device (Trevor, 2026-12-23: "an optional download for ppl ...
	 * within the app"): its size and Download, how far it is, then a way to delete it. One row
	 * that never changes height, wherever captions or the Transcript are waiting for it.
	 */
	interface Props {
		/** What the person was after when they pressed Download, turned on with it. */
		turnsOn: 'captions' | 'transcript';
	}
	let { turnsOn }: Props = $props();

	$effect(() => void captionsModel.look());

	const { state: at } = $derived(captionsModel);
	const status = $derived.by(() => {
		if (at === 'downloading') return t('voice.captions.far', { percent: captionsModel.percent });
		if (at === 'ready') return t('voice.captions.here');
		if (at === 'stopped') return t('voice.captions.stopped');
		if (at === 'broken') return t('voice.captions.broken');
		return t('voice.captions.size', { size: DOWNLOAD_MB });
	});

	function download(): void {
		callSettings.update({ [turnsOn]: true });
		void captionsModel.download();
	}
	function remove(): void {
		callSettings.update({ captions: false, transcript: false });
		void captionsModel.remove();
	}
</script>

<div class="download" data-testid="captions-download">
	<span class="text">
		<span>{t('voice.captions.download')}</span>
		<span class="status" role="status">{status}</span>
	</span>
	{#if at === 'ready'}
		<DeleteButton label={t('voice.captions.delete')} onclick={remove} />
	{:else}
		<Button
			icon="download"
			disabled={at !== 'missing' && at !== 'stopped'}
			onclick={download}
			aria-label={t('voice.captions.get')}>{t('voice.captions.button')}</Button
		>
	{/if}
</div>

<style>
	.download {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-block-size: var(--tap-target);
	}
	.text {
		display: grid;
		min-inline-size: 0;
	}
	/* Its longest words take one line on a phone; the others never make the row taller. */
	.status {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
</style>
