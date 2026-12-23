<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { FORUM_BOARDS, type ForumPostRequest } from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { adminStatus } from '#lib/features/admin/admin-status.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import ForumGate from './ForumGate.svelte';
	import ForumRules from './ForumRules.svelte';
	import PostForm from './PostForm.svelte';
	import PostRows from './PostRows.svelte';
	import { forumAccess } from './forum-access.svelte.ts';
	import { startPost } from './forum-api.ts';
	import { forumList } from './forum-list.svelte.ts';
	import { forumRules } from './forum-rules.svelte.ts';
	import { boardOptions, gameOptions } from './forum-text.ts';

	/**
	 * The forum (Trevor, 2026-12-23: "A: In the app, one list"): every post in one list, pinned
	 * first and then by latest activity, narrowed by words, board and game, in numbered pages.
	 */
	const ALL = 'all';
	/** In place of a board, for admins: what reports hid, on any board. */
	const HIDDEN = 'hidden';
	const mayRead = $derived(forumAccess.mayRead);
	const boards = $derived([
		{ value: ALL, label: t('forum.board.all') },
		...(account.admin
			? [{ value: HIDDEN, label: t('forum.board.hidden', { count: adminStatus.hiddenPosts }) }]
			: []),
		...boardOptions()
	]);
	let writing = $state(false);
	const narrowed = $derived(
		Boolean(forumList.search.trim() || forumList.board || forumList.game || forumList.hidden)
	);

	$effect(() => {
		if (mayRead) void forumList.load();
		else forumList.forget();
	});

	async function write() {
		if (await forumRules.ready()) writing = true;
	}

	async function send(post: ForumPostRequest) {
		const { post: started } = await startPost(post);
		forumList.reset();
		void goto(resolve('/forum/[n]', { n: String(started.n) }));
	}

	function turn(page: number) {
		forumList.turn(page);
		window.scrollTo({ top: 0 });
	}
</script>

{#snippet actions()}
	<IconButton icon="info" label={t('forum.rules')} onclick={() => forumRules.read()} />
	<IconButton icon="add" label={t('forum.new')} onclick={() => void write()} />
{/snippet}

{#snippet toolbar()}
	<div class="filters">
		<div class="search">
			<SearchField
				label={t('forum.search')}
				placeholder={t('forum.search')}
				value={forumList.search}
				oninput={(words) => forumList.look(words)}
				shortcut
			/>
		</div>
		<Select
			label={t('forum.board')}
			hideLabel
			value={forumList.hidden ? HIDDEN : (forumList.board ?? ALL)}
			options={boards}
			onChange={(value) =>
				forumList.narrow({
					board: FORUM_BOARDS.find((b) => b === value),
					hidden: value === HIDDEN
				})}
		/>
		<Select
			label={t('forum.game')}
			hideLabel
			value={forumList.game ?? ALL}
			options={[{ value: ALL, label: t('forum.game.all') }, ...gameOptions()]}
			onChange={(value) => forumList.narrow({ game: value === ALL ? undefined : value })}
		/>
	</div>
{/snippet}

<Page
	title={t('forum.title')}
	actions={mayRead ? actions : undefined}
	toolbar={mayRead ? toolbar : undefined}
>
	<ForumGate>
		{#if forumList.failed}
			<div class="failed">
				<p>{forumList.failed}</p>
				<Button icon="refresh" onclick={() => void forumList.load()}>{t('forum.tryAgain')}</Button>
			</div>
		{:else if !forumList.data}
			<p>{t('forum.loading')}</p>
		{:else}
			{@const { posts, page, pages } = forumList.data}
			{#if posts.length}<PostRows {posts} />{:else}<NoneState
					icon={narrowed ? 'search' : 'forum'}
					text={narrowed ? t('none.matches') : t('none.posts')}
					fill
				/>{/if}
			<nav class="pages" aria-label={t('forum.title')}>
				<Button icon="back" disabled={page <= 1} onclick={() => turn(page - 1)}
					>{t('forum.newer')}</Button
				>
				<span>{t('forum.page', { page, pages })}</span>
				<Button icon="forward" disabled={page >= pages} onclick={() => turn(page + 1)}
					>{t('forum.older')}</Button
				>
			</nav>
		{/if}
	</ForumGate>
</Page>

<PostForm
	bind:open={writing}
	start={{ board: forumList.board, game: forumList.game }}
	onSend={send}
/>
<ForumRules />

<style>
	.filters {
		display: grid;
		flex: 1 1 100%;
		grid-template-columns: minmax(0, 1fr) repeat(2, minmax(0, 14rem));
		gap: var(--space-2);
	}
	.pages {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		padding-top: var(--space-4);
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	.failed {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	@media (max-width: 44rem) {
		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.search {
			grid-column: 1 / -1;
		}
	}
</style>
