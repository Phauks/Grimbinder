<script lang="ts">
	import PostPage from '#lib/features/forum/PostPage.svelte';
	import type { PageProps } from './$types';

	/** A request only its writer and the admins read, by its number. */
	let { params }: PageProps = $props();
</script>

{#key params.id}
	<PostPage n={Number(params.id)} kept />
{/key}
