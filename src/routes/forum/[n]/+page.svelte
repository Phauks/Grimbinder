<script lang="ts">
	import PostPage from '#lib/features/forum/PostPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

{#key params.n}
	<PostPage n={Number(params.n)} />
{/key}
