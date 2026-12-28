<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ApiCall } from '#lib/core/api-guide/index.ts';
	import GuideFields from '#lib/features/modes/GuideFields.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { alsoTexts, needText } from './call-text.ts';
	import MethodName from './MethodName.svelte';

	/** What one call does, what it needs, and every field it is sent and answers with. */
	interface Props {
		call: ApiCall;
	}
	let { call }: Props = $props();
</script>

<div class="call" data-testid="api-call">
	<h2>{call.name}</h2>
	{#each [call.path, call.orAt] as path (path)}
		{#if path}
			<div class="address"><MethodName method={call.method} /><code>{path}</code></div>
		{/if}
	{/each}
	<p>{call.about}</p>
	<p><span class="muted">{t('developers.needs')}:</span> {needText(call.needs)}</p>
	{#each alsoTexts(call) as text (text)}<p>{text}</p>{/each}
	{#if call.notes.length}
		<ul>
			{#each call.notes as note (note)}<li>{note}</li>{/each}
		</ul>
	{/if}
	{#if call.fileGuide}
		<div>
			<Button variant="quiet" icon="fileGuide" href={resolve('/workshop/file-guide')}
				>{t('workshop.guide.title')}</Button
			>
		</div>
	{/if}
	{#each call.fields as part (part.title)}
		<section>
			<h3>{part.title}</h3>
			{#if part.about}<p class="muted">{part.about}</p>{/if}
			<GuideFields fields={part.fields} />
		</section>
	{/each}
</div>

<style>
	.call,
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	section {
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}
	h2,
	h3,
	p {
		margin: 0;
	}
	h3 {
		font-size: 1.05rem;
	}
	.address {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		overflow-wrap: anywhere;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-inline-start: 1.2em;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
