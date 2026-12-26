<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/** The names Supporters chose to show, on the Credits page (plan M196). Without amounts. */
	let { names }: { names: readonly string[] } = $props();
</script>

<PageSection
	title={t('support.supporters')}
	collapsible
	storageKey="credits-supporters"
	count={names.length}
>
	<p>{t('support.supporters.thanks')}</p>
	{#if names.length}
		<ul>
			<!-- Two people can show the same name. -->
			{#each names as name, i (i)}<li>{name}</li>{/each}
		</ul>
	{:else}
		<NoneState text={t('support.supporters.none')} />
	{/if}
</PageSection>

<style>
	p {
		margin: 0;
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: var(--space-2) var(--space-4);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
