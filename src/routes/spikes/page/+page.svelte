<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { page } from '$app/state';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ClearableField from '#lib/ui/primitives/ClearableField.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	let query = $state('');
	// `?long`: a long title beside a wide text button, the case that once broke titles mid-word.
	const long = $derived(page.url.searchParams.has('long'));
	// `?columns`: content in Page `columns` (Account), with no side column.
	const columns = $derived(page.url.searchParams.has('columns'));
</script>

<svelte:head>
	<title>Page layout preview · {APP_NAME}</title>
</svelte:head>

<!-- Every slot of the shared page layout, for the page-layout e2e tests. -->
<Page
	title={long ? 'Two games at once with a longer page title' : 'Page layout preview'}
	{columns}
	side={columns ? undefined : sideColumn}
>
	{#snippet actions()}
		<IconButton icon="share" label="Share" />
		<Button>{long ? 'Inspect the second town' : 'Action'}</Button>
	{/snippet}
	{#snippet subtitle()}Subtitle line{/snippet}
	{#snippet toolbar()}
		<ClearableField bind:value={query}>
			<input type="search" aria-label="Search" bind:value={query} />
		</ClearableField>
	{/snippet}
	<PageSection title="First section">
		<p>None</p>
	</PageSection>
	<PageSection title="Second section" collapsible storageKey="spike-page-second">
		<p>Collapsible content</p>
	</PageSection>
	{#if columns}
		<PageSection title="Third section">
			<p>None</p>
		</PageSection>
	{/if}
</Page>

{#snippet sideColumn()}
	<PageSection title="Side">
		<p>Side column</p>
	</PageSection>
{/snippet}
