<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';

	/** One of the Credits page's own pages, with the way back to it. */
	let { children }: { children: Snippet } = $props();
</script>

<Page crumbs={[{ label: t('shell.credits'), href: resolve('/credits') }]}>
	{@render children()}
</Page>
