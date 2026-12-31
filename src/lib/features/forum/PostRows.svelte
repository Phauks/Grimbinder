<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import type { ForumPost } from '#lib/core/forum/forum.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { newReplies } from './forum-seen.ts';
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
	 * The forum's posts, one row each: its title and how many replies it has, then where it is and
	 * who started it, whether it is answered, and at the end when someone last wrote in it, so
	 * that time never reads as the starter's (Trevor picked it, 2026-12-31). A request says what
	 * it asks for in place of its board, and how far it is once an admin has said. The whole row
	 * opens the post.
	 */
	let { posts }: { posts: readonly ForumPost[] } = $props();

	const newIn = newReplies();
	/** The styles' own width for a narrow row, where the name alone has to do. */
	const phone = new MediaQuery('max-width: 44rem', false);
	const place = (post: ForumPost) =>
		[
			gameOf(post),
			post.writer &&
				(phone.current
					? writerName(post.writer, post.request)
					: t('forum.startedBy', { name: writerName(post.writer, post.request) }))
		].filter(Boolean);
</script>

<ul data-testid="forum-posts">
	{#each posts as post (hrefOf(post))}
		{@const fresh = newIn(post)}
		<li>
			<span class="face"><PersonAvatar person={post.writer ?? null} /></span>
			<span class="title">
				{#if post.pinned}<span class="mark"><Icon name="pinFace" /></span><span
						class="visually-hidden">{t('forum.pinned')}</span
					>{/if}
				{#if post.request?.private}<span class="mark"><Icon name="lock" /></span><span
						class="visually-hidden">{t('forum.isKept')}</span
					>{/if}
				{#if post.hidden}<span class="mark"><Icon name="hide" /></span><span class="visually-hidden"
						>{t('forum.isHidden')}</span
					>{/if}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- hrefOf resolves it -->
				<a href={hrefOf(post)}>{postTitle(post)}</a>
			</span>
			<span class="replies">
				{#if fresh}<b class="new">{t('forum.newReplies', { count: fresh })}</b>{/if}
				<Icon name="messages" /><span aria-hidden="true">{intl.number(post.replies)}</span>
				<span class="visually-hidden">{t('forum.replyCount', { count: post.replies })}</span>
			</span>
			<span class="under">
				<span class="where"
					><b>{post.request ? requestTag(post.request) : boardName(post.board)}</b
					>{#each place(post) as each (each)}{` · ${each}`}{/each}</span
				>
				<span class="ago">{agoText(post.lastAt)}</span>
				{#if post.settled}<span class="answered"><Icon name="check" />{t('forum.isSettled')}</span
					>{/if}
				{#if post.request && post.request.status !== 'new'}<span class="pill"
						><StatusPill status={post.request.status} /></span
					>{/if}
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
		gap: 0.2em var(--space-3);
		padding-block: var(--space-3);
		border-bottom: var(--card-border);
	}
	.face {
		grid-row: 1 / 3;
		width: calc(2 * var(--icon-size));
		height: calc(2 * var(--icon-size));
	}
	.title {
		font-weight: 600;
		line-height: calc(1.3 * var(--line-spacing));
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}
	a {
		color: inherit;
		text-decoration: none;
	}
	a::after {
		position: absolute;
		inset: 0;
		content: '';
	}
	.mark {
		display: inline-flex;
		margin-inline-end: 0.2em;
		color: var(--heading);
		vertical-align: -0.15em;
		--icon-size: 1.15em;
	}
	.replies {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.35em;
		color: var(--on-surface-muted);
		font-size: 0.95rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.new {
		margin-inline-end: 0.4em;
		padding: 0.2em 0.6em;
		border-radius: var(--radius-full);
		background: var(--accent);
		color: var(--on-accent, var(--on-surface));
		font-size: 0.8rem;
		line-height: 1.15;
	}
	.under {
		grid-column: 2 / -1;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.where {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.where b {
		color: var(--heading);
		font-weight: 600;
	}
	.answered {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		color: var(--heading);
		font-weight: 600;
		--icon-size: 1.15em;
	}
	.answered,
	.pill {
		flex: none;
	}
	/* Under the replies it belongs to, at the row's end. */
	.ago {
		flex: none;
		order: 1;
		margin-inline-start: auto;
	}
	/* A narrow row says it with the rest, and what the post is at its end. */
	@media (max-width: 44rem) {
		li {
			align-items: start;
		}
		.under {
			gap: 0.35em;
		}
		.ago {
			order: 0;
			margin-inline: 0 auto;
		}
		.ago::before {
			content: '· ';
		}
	}
	@media (hover: hover) and (pointer: fine) {
		li:hover a {
			text-decoration: underline;
			text-underline-offset: 0.15em;
		}
	}
</style>
