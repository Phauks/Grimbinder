<script lang="ts">
	import { goto } from '$app/navigation';
	import { FORUM_BOARDS, readStatus, type ForumPostRequest } from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import ForumGate from './ForumGate.svelte';
	import OwnRequests from './OwnRequests.svelte';
	import PostForm from './PostForm.svelte';
	import PostRows from './PostRows.svelte';
	import { forumAccess } from './forum-access.svelte.ts';
	import { startPost } from './forum-api.ts';
	import { forumList } from './forum-list.svelte.ts';
	import { forumRules } from './forum-rules.svelte.ts';
	import { boardOptions, gameOptions, postHref, requestHref, statusOptions } from './forum-text.ts';
	import type { SentRequest } from './request-draft.svelte.ts';
	import { copyRequests, downloadRequests } from './request-export.ts';

	/**
	 * The forum (Trevor, 2026-12-23: "A: In the app, one list"): every post in one list, pinned
	 * first and then by latest activity, narrowed by words, board and game (on App requests,
	 * by status), in numbered pages.
	 */
	const ALL = 'all';
	/** In place of a board, for admins: what reports hid, on any board. */
	const HIDDEN = 'hidden';
	const mayRead = $derived(forumAccess.mayRead);
	const boards = $derived([
		{ value: ALL, label: t('forum.board.all') },
		...(account.admin ? [{ value: HIDDEN, label: t('forum.board.hidden') }] : []),
		...boardOptions()
	]);
	let writing = $state(false);
	const narrowed = $derived(
		Boolean(
			forumList.search.trim() ||
			forumList.board ||
			forumList.game ||
			forumList.status ||
			forumList.hidden
		)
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
		show(postHref(started.n));
	}

	function requested(sent: SentRequest) {
		forumList.reset();
		if ('waiting' in sent) toast(t('reports.waiting'));
		else show('post' in sent ? postHref(sent.post) : requestHref(sent.request));
	}

	// eslint-disable-next-line svelte/no-navigation-without-resolve -- postHref and requestHref resolve it
	const show = (to: string) => void goto(to);

	// For admins, to hand the requests on the page off (Trevor, 2026-10-27).
	const requests = $derived(forumList.data?.posts.filter((post) => post.request) ?? []);
	const more = $derived<MenuEntry[]>([
		{
			value: 'copy',
			label: t('forum.copyShown'),
			icon: 'copy',
			disabled: !requests.length,
			onSelect: () => void copyRequests(requests)
		},
		{
			value: 'download',
			label: t('forum.downloadShown'),
			icon: 'download',
			disabled: !requests.length,
			onSelect: () => void downloadRequests(requests)
		}
	]);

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
		{#if forumList.board === 'requests'}
			<Select
				label={t('reports.status')}
				hideLabel
				value={forumList.status ?? ALL}
				options={[{ value: ALL, label: t('forum.anyStatus') }, ...statusOptions()]}
				onChange={(value) => forumList.narrow({ status: readStatus(value) })}
			/>
		{:else}
			<Select
				label={t('forum.game')}
				hideLabel
				value={forumList.game ?? ALL}
				options={[{ value: ALL, label: t('forum.game.all') }, ...gameOptions()]}
				onChange={(value) => forumList.narrow({ game: value === ALL ? undefined : value })}
			/>
		{/if}
	</div>
{/snippet}

<Page
	title={t('forum.title')}
	actions={mayRead ? actions : undefined}
	toolbar={mayRead ? toolbar : undefined}
	more={mayRead && account.admin ? more : undefined}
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
	{#if forumAccess.bar === 'age'}<OwnRequests />{/if}
</Page>

<PostForm
	bind:open={writing}
	start={{ board: forumList.board, game: forumList.game }}
	onSend={send}
	onRequest={requested}
/>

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
