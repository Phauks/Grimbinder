<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';

	/** One of the Credits page's own pages, with the way back to it. */
	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<Page {title}>
	{#snippet subtitle()}
		<Crumbs crumbs={[{ label: t('shell.credits'), href: resolve('/credits') }]} />
	{/snippet}
	{@render children()}
</Page>
