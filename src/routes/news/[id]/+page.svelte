<script lang="ts">
	import NewsPostPage from '#lib/features/news/NewsPostPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

{#key params.id}
	<NewsPostPage id={params.id} />
{/key}
