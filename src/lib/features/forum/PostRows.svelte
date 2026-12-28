<script lang="ts">
	import type { ForumPost } from '#lib/core/forum/forum.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import {
		agoText,
		boardName,
		gameOf,
		hrefOf,
		postTitle,
		requestTag,
		writerName
	} from './forum-text.ts';
	import StatusPill from './StatusPill.svelte';

	/**
	 * The forum's posts, one row each: who started it, its title, then board, game, writer and
	 * latest activity, with how many replies at the end. A request says what it asks for in place
	 * of its board, and how far it is once an admin has said. The whole row opens the post.
	 */
	let { posts }: { posts: readonly ForumPost[] } = $props();

	const line = (post: ForumPost) =>
		[gameOf(post), post.writer && writerName(post.writer, post.request), agoText(post.lastAt)]
			.filter(Boolean)
			.join(' · ');
</script>

<ul data-testid="forum-posts">
	{#each posts as post (hrefOf(post))}
		<li>
			<span class="face"><PersonAvatar person={post.writer ?? null} /></span>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- hrefOf resolves it -->
			<a href={hrefOf(post)}>
				<span class="title">{postTitle(post)}</span>
				<span class="line"
					><b>{post.request ? requestTag(post.request) : boardName(post.board)}</b
					>{` · ${line(post)}`}</span
				>
			</a>
			{#if post.request && post.request.status !== 'new'}<span class="pill"
					><StatusPill status={post.request.status} /></span
				>{/if}
			<span class="state">
				{#if post.pinned}<Icon name="pinFace" /><span class="visually-hidden"
						>{t('forum.pinned')}</span
					>{/if}
				{#if post.request?.private}<Icon name="lock" /><span class="visually-hidden"
						>{t('forum.isKept')}</span
					>{/if}
				{#if post.hidden}<Icon name="hide" /><span class="visually-hidden"
						>{t('forum.isHidden')}</span
					>{/if}
				{#if post.settled}<span class="settled"><Icon name="check" /></span><span
						class="visually-hidden">{t('forum.isSettled')}</span
					>{/if}
				<Icon name="messages" /><span aria-hidden="true">{post.replies}</span>
				<span class="visually-hidden">{t('forum.replyCount', { count: post.replies })}</span>
			</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-3);
		border-bottom: var(--card-border);
	}
	.face {
		width: calc(2 * var(--icon-size));
		height: calc(2 * var(--icon-size));
	}
	a {
		display: grid;
		gap: 0.2em;
		min-width: 0;
		color: inherit;
		text-decoration: none;
	}
	a::after {
		position: absolute;
		inset: 0;
		content: '';
	}
	.title {
		font-weight: 600;
		line-height: calc(1.3 * var(--line-spacing));
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}
	.line {
		overflow: hidden;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.line b {
		color: var(--heading);
		font-weight: 600;
	}
	.state {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.35em;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	li:has(.pill) {
		grid-template-columns: auto minmax(0, 1fr) auto auto;
	}
	li:has(.pill) .state {
		min-width: 5em;
	}
	@media (max-width: 44rem) {
		li:has(.pill) {
			grid-template-columns: auto minmax(0, 1fr) auto;
		}
		li:has(.pill) > * {
			grid-row: 1;
		}
		.pill {
			grid-column: 3;
			align-self: start;
			justify-self: end;
		}
		li:has(.pill) .state {
			grid-column: 3;
			align-self: end;
		}
	}
	.settled {
		display: inline-flex;
		color: var(--heading);
	}
	@media (hover: hover) and (pointer: fine) {
		li:hover .title {
			text-decoration: underline;
			text-underline-offset: 0.15em;
		}
	}
</style>
