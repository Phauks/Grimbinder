<script lang="ts">
	import { onMount } from 'svelte';
	import type { ForumPost } from '#lib/core/forum/forum.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fetchPosts } from './forum-api.ts';
	import PostRows from './PostRows.svelte';

	/**
	 * The requests someone sent the admins, for whoever can't be in the forum: asking for a fix
	 * takes no age, and neither does reading the answer.
	 */
	let posts = $state.raw<ForumPost[]>([]);

	onMount(async () => {
		// Without them the page still says what it is for.
		posts = (await fetchPosts({ board: 'requests', page: 1 }).catch(() => undefined))?.posts ?? [];
	});
</script>

{#if posts.length}
	<h2>{t('forum.yourRequests')}</h2>
	<PostRows {posts} />
{/if}

<style>
	h2 {
		margin: var(--space-5) 0 var(--space-2);
		color: var(--heading);
		font-size: 1.1rem;
	}
</style>
