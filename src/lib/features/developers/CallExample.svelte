<script lang="ts">
	import type { ApiCall } from '#lib/core/api-guide/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import { CHECKSUM_SCRIPT, curl } from './call-text.ts';

	/** One call made for real: what to send, what comes back, and how to sum what is published. */
	interface Props {
		call: ApiCall;
	}
	let { call }: Props = $props();
</script>

{#snippet file(title: string, text: string, fileName: string, type?: string)}
	<FileView
		{title}
		{text}
		{fileName}
		{type}
		copyLabel={t('developers.copy')}
		downloadLabel={t('developers.download')}
	/>
{/snippet}

<div class="example" data-testid="api-example">
	{@render file(t('developers.call'), curl(call), `${call.id}.sh`, 'text/plain')}
	{#if call.example.answer !== undefined}
		{@render file(
			t('developers.answer'),
			JSON.stringify(call.example.answer, null, 2),
			`${call.id}-answer.json`
		)}
	{/if}
	{#if call.checksum}
		{@render file(t('developers.checksum'), CHECKSUM_SCRIPT, 'checksum.js', 'text/javascript')}
	{/if}
</div>

<style>
	.example {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
</style>
