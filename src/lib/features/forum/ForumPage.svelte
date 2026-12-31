<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import {
		FORUM_BOARDS,
		POSTS_A_PAGE,
		readStatus,
		type ForumPostRequest
	} from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PageNumbers from '#lib/ui/primitives/PageNumbers.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import ForumGate from './ForumGate.svelte';
	import OwnRequests from './OwnRequests.svelte';
	import PostForm from './PostForm.svelte';
	import PostRows from './PostRows.svelte';
	import { forumAccess } from './forum-access.svelte.ts';
	import { startPost } from './forum-api.ts';
	import { forumList } from './forum-list.svelte.ts';
	import { HIDDEN, MINE } from './forum-place.ts';
	import { forumRules } from './forum-rules.svelte.ts';
	import { boardOptions, gameOptions, postHref, requestHref, statusOptions } from './forum-text.ts';
	import type { SentRequest } from './request-draft.svelte.ts';
	import { copyRequests, downloadRequests } from './request-export.ts';

	/**
	 * The forum (Trevor, 2026-12-23: "A: In the app, one list"): every post in one list, pinned
	 * first and then by latest activity, narrowed by words, board and game (on App requests,
	 * by status), in numbered pages whose bar is held at the foot of the screen.
	 */
	const ALL = 'all';
	const mayRead = $derived(forumAccess.mayRead);
	const boards = $derived([
		{ value: ALL, label: t('forum.board.all') },
		{ value: MINE, label: t('forum.board.mine') },
		...(account.admin ? [{ value: HIDDEN, label: t('forum.board.hidden') }] : []),
		...boardOptions()
	]);
	let writing = $state(false);
	const place = $derived(forumList.place);
	const narrowed = $derived(
		Boolean(
			forumList.search.trim() ||
			place.board ||
			place.mine ||
			place.game ||
			place.status ||
			place.hidden
		)
	);

	const phone = new MediaQuery('max-width: 40rem', false);

	let fresh = true;
	$effect(() => {
		const { hash } = route.url;
		if (!mayRead) return untrack(() => forumList.forget());
		untrack(() => forumList.open(hash, fresh));
		fresh = false;
	});
	// On the way to a post, words typed just before mustn't bring the list back.
	beforeNavigate(({ to }) => {
		if (to?.route.id !== route.route.id) forumList.leave();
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
</script>

{#snippet actions()}
	<IconButton icon="info" label={t('forum.rules')} onclick={() => forumRules.read()} />
	<IconButton icon="add" label={t('forum.new')} onclick={() => void write()} />
{/snippet}

{#snippet toolbar()}
	<SearchField
		label={t('forum.search')}
		placeholder={phone.current ? t('forum.searchShort') : t('forum.search')}
		value={forumList.search}
		oninput={(words) => forumList.look(words)}
	/>
	<Select
		label={t('forum.board')}
		hideLabel
		value={place.mine ? MINE : place.hidden ? HIDDEN : (place.board ?? ALL)}
		options={boards}
		onChange={(value) =>
			forumList.narrow({
				board: FORUM_BOARDS.find((b) => b === value),
				mine: value === MINE,
				hidden: value === HIDDEN
			})}
	/>
	{#if place.board === 'requests'}
		<Select
			label={t('reports.status')}
			hideLabel
			value={place.status ?? ALL}
			options={[{ value: ALL, label: t('forum.anyStatus') }, ...statusOptions()]}
			onChange={(value) => forumList.narrow({ status: readStatus(value) })}
		/>
	{:else}
		<Select
			label={t('forum.game')}
			hideLabel
			value={place.game ?? ALL}
			options={[{ value: ALL, label: t('forum.game.all') }, ...gameOptions()]}
			onChange={(value) => forumList.narrow({ game: value === ALL ? undefined : value })}
		/>
	{/if}
{/snippet}

{#snippet foot()}
	{#if forumList.data}
		{@const { page, pages, count } = forumList.data}
		<PageNumbers
			{page}
			{pages}
			{count}
			size={POSTS_A_PAGE}
			all={t('forum.count', { count })}
			onTurn={(to) => forumList.turn(to)}
		/>
	{/if}
{/snippet}

<Page
	foot={mayRead && forumList.data ? foot : undefined}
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
			{@const { posts } = forumList.data}
			<div class="posts" aria-busy={forumList.busy}>
				{#if posts.length}{#key posts}<PostRows {posts} />{/key}{:else}<NoneState
						icon={narrowed ? 'search' : 'forum'}
						text={narrowed ? t('none.matches') : t('none.posts')}
						fill
					/>{/if}
			</div>
		{/if}
	</ForumGate>
	{#if forumAccess.bar === 'age'}<OwnRequests />{/if}
</Page>

<PostForm
	bind:open={writing}
	start={{ board: place.board, game: place.game }}
	onSend={send}
	onRequest={requested}
/>

<style>
	.posts {
		transition: opacity var(--duration-fast);
	}
	/* Another page is on its way: these posts stay, faint, until it comes. */
	.posts[aria-busy='true'] {
		opacity: 0.5;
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
</style>
