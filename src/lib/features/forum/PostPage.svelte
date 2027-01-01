<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page as route } from '$app/state';
	import {
		FORUM_CHAT,
		forumLine,
		MAX_POST_TEXT,
		REPORTS_TO_HIDE,
		type ForumAction,
		type ForumReply,
		type ForumThread,
		type ForumWords
	} from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ActSheet from '#lib/features/admin/ActSheet.svelte';
	import { adminStatus } from '#lib/features/admin/admin-status.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import AuthorLink from '#lib/features/workshop/AuthorLink.svelte';
	import NeedsUsername from '#lib/features/workshop/NeedsUsername.svelte';
	import PostHead from '#lib/features/workshop/PostHead.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PageNumbers from '#lib/ui/primitives/PageNumbers.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import WebText from '#lib/ui/primitives/WebText.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import ForumGate from './ForumGate.svelte';
	import PostForm from './PostForm.svelte';
	import ReplyForm from './ReplyForm.svelte';
	import { forumAccess } from './forum-access.svelte.ts';
	import { changeThread, fetchThread } from './forum-api.ts';
	import { forumList } from './forum-list.svelte.ts';
	import { forumRules } from './forum-rules.svelte.ts';
	import { keepSeen } from './forum-seen.ts';
	import { agoText, boardName, gameOf, postTitle, requestTag, writerName } from './forum-text.ts';
	import { keepReply, keptReply, replyPlace } from './forum-words.ts';
	import { copyRequest, downloadRequest } from './request-export.ts';
	import RequestSentPanel from './RequestSentPanel.svelte';
	import RequestStatusLine from './RequestStatusLine.svelte';

	/**
	 * One post, the reply that settled it, then the others in pages, one level under each, and a
	 * reply of your own. Everyone's words
	 * have a menu: your own to edit or delete, someone else's to report or block, whoever started the post
	 * marks the reply that settled it, and admins delete, pin and close. `kept` is a request that
	 * isn't in the forum: only its writer, of any age, and the admins read it.
	 */
	let { n, kept = false }: { n: number; kept?: boolean } = $props();

	/** How much of someone's words a report starts with; the admins get all of them. */
	const QUOTED = 500;
	const REPLIES_A_PAGE = 50;

	const mayRead = $derived(kept ? account.status === 'signed-in' : forumAccess.mayRead);
	/** `null` once the post is known to be gone. */
	let thread = $state.raw<ForumThread | null>();
	let failed = $state<string>();
	let busy = $state(false);
	let reply = $state('');
	let sharing = $state(false);
	let editing = $state(false);
	/** The dialog for a reply under a reply, or for changing one's own. */
	let form = $state.raw<{ kind: 'under' | 'edit'; reply: ForumReply }>();
	/** What Delete or Block asks about, kept while its question closes. */
	let choice = $state.raw<{ kind: 'remove' | 'block'; reply?: ForumReply }>({ kind: 'remove' });
	let asking = $state(false);
	const place = $derived(replyPlace(n, kept));
	let writing = $state<HTMLElement>();
	let heading = $state<HTMLElement>();

	/** The answer with what was said under it, right after the post. */
	const answer = $derived(thread?.replies.find((each) => each.settled));
	const answers = $derived(
		answer
			? (thread?.replies.filter((each) => each === answer || each.under === answer.id) ?? [])
			: []
	);
	const others = $derived(thread?.replies.filter((each) => !answers.includes(each)) ?? []);
	const pages = $derived(Math.max(1, Math.ceil(others.length / REPLIES_A_PAGE)));
	/** In the address, so Back and a reload keep it. */
	const page = $derived(
		Math.min(
			pages,
			Math.max(1, Math.trunc(Number(route.url.hash.match(/^#page=(\d+)$/)?.[1] ?? 1)))
		)
	);
	const shown = $derived(others.slice((page - 1) * REPLIES_A_PAGE, page * REPLIES_A_PAGE));

	async function turn(to: number) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address
		await goto(to > 1 ? `#page=${to}` : route.url.pathname, { reset: false });
		heading?.scrollIntoView({ block: 'start' });
	}

	function toReply() {
		writing?.scrollIntoView({ block: 'center' });
		writing?.querySelector('textarea')?.focus({ preventScroll: true });
	}

	/** An admin's say about someone else's words: with a reason, and the writer is told. */
	let sheet = $state<ReturnType<typeof ActSheet>>();

	function show(next: ForumThread | undefined) {
		thread = next ?? null;
		if (next) keepSeen({ n, replies: next.post.replies, private: kept });
		if (next && !kept) forumRules.accepted = next.accepted;
	}

	async function load() {
		failed = undefined;
		try {
			show(await fetchThread(n, kept));
		} catch (e) {
			failed = errorMessage(e);
		}
	}
	$effect(() => {
		if (mayRead) void load();
	});

	// What was typed here before, for whoever is signed in now; then kept as it is typed.
	$effect(() => {
		void account.user?.id;
		const before = place;
		reply = untrack(() => keptReply(before));
	});
	$effect(() => keepReply(place, reply));

	/** Does something to the post and shows it after; true when it worked. */
	async function change(action: ForumAction, body: object = {}): Promise<boolean> {
		busy = true;
		try {
			show(await changeThread(n, kept, action, body));
			return true;
		} catch (e) {
			toast(t('forum.failed'), errorMessage(e));
			return false;
		} finally {
			busy = false;
		}
	}
	const write = async (action: ForumAction, body: object) =>
		(kept || (await forumRules.ready())) && (await change(action, body));

	async function sendReply() {
		if (!(await write('reply', { text: reply.trim() }))) return;
		reply = '';
		await tick();
		if (page === pages) return;
		// To where it is.
		await turn(pages);
		writing?.scrollIntoView({ block: 'end' });
	}

	function ask(kind: 'remove' | 'block', about?: ForumReply) {
		choice = { kind, reply: about };
		asking = true;
	}

	async function confirmed() {
		const { kind, reply: about } = choice;
		// With the post itself gone from view, the list is where to be.
		if ((await change(kind, about ? { reply: about.id } : {})) && !thread) {
			await forumList.back();
		}
	}

	/** To the admins, who get the words as our server reads them; here is only their start. */
	function report(name: string, words: ForumWords, about?: ForumReply) {
		const text = words.text.length > QUOTED ? `${words.text.slice(0, QUOTED)}…` : words.text;
		reportDialog.show({
			kind: 'removal',
			title: t(about ? 'reports.about.forumReply' : 'reports.about.post', { name }),
			body: t('reports.about.postText', { text }),
			message: { chat: FORUM_CHAT, line: forumLine({ n, reply: about?.id }) }
		});
	}

	/** An admin did something to the post or a reply: the page as it is now, or the list. */
	async function acted() {
		void adminStatus.refresh().catch(() => undefined);
		await load();
		if (thread === null) await forumList.back();
	}

	/** What the menu beside someone's words offers; `about` is a reply, none for the post. */
	function entries(words: ForumWords, about?: ForumReply): MenuEntry[] {
		if (!thread || !words.writer) return [];
		const { post } = thread;
		const { username } = words.writer;
		const list: MenuEntry[] = [];
		if (about && thread.words.mine && !kept) {
			list.push({
				value: 'settle',
				label: about.settled ? t('forum.unsettle') : t('forum.settle'),
				icon: 'check',
				onSelect: () => void change('settle', { reply: about.settled ? null : about.id })
			});
		}
		if (words.mine) {
			list.push({
				value: 'edit',
				label: t('forum.edit'),
				icon: 'edit',
				onSelect: () => (about ? (form = { kind: 'edit', reply: about }) : (editing = true))
			});
		}
		if (!about && account.admin && !kept) {
			list.push(
				{
					value: 'pin',
					label: post.pinned ? t('forum.unpin') : t('forum.pin'),
					icon: post.pinned ? 'unpinFace' : 'pinFace',
					onSelect: () => void change('pin', { on: !post.pinned })
				},
				{
					value: 'close',
					label: post.closed ? t('forum.reopen') : t('forum.close'),
					icon: post.closed ? 'unlock' : 'lock',
					onSelect: () => void change('close', { on: !post.closed })
				}
			);
		}
		const act = (action: 'delete-post' | 'put-back') => () =>
			sheet?.ask({ action, name: username, post: forumLine({ n, reply: about?.id }) });
		if (account.admin && words.hidden) {
			list.push({
				value: 'put-back',
				label: t('forum.putBack'),
				icon: 'undo',
				onSelect: act('put-back')
			});
		}
		if (words.mine || account.admin) {
			list.push({
				value: 'delete',
				label: t('forum.delete'),
				icon: 'remove',
				onSelect: words.mine || kept ? () => ask('remove', about) : act('delete-post')
			});
		}
		if (!words.mine && !kept) {
			list.push(
				{
					value: 'report',
					label: t('forum.report'),
					icon: 'report',
					onSelect: () => report(username, words, about)
				},
				{
					value: 'block',
					label: t('forum.block', { name: username }),
					icon: 'block',
					onSelect: () => ask('block', about)
				}
			);
		}
		if (!about && account.admin && post.request) {
			const opened = thread;
			list.push(
				{
					value: 'copy',
					label: t('reports.copy'),
					icon: 'copy',
					divider: true,
					onSelect: () => void copyRequest(opened)
				},
				{
					value: 'download',
					label: t('reports.downloadOne'),
					icon: 'download',
					onSelect: () => void downloadRequest(opened)
				}
			);
		}
		return list;
	}

	const chosenName = $derived((choice.reply ?? thread?.words)?.writer?.username ?? '');
	const question = $derived(
		choice.kind === 'block'
			? { title: t('forum.block', { name: chosenName }), text: t('forum.blockText') }
			: choice.reply
				? { title: t('forum.deleteReplyTitle'), text: t('forum.deleteReplyText') }
				: kept
					? { title: t('forum.deleteRequestTitle'), text: t('forum.deleteRequestText') }
					: { title: t('forum.deletePostTitle'), text: t('forum.deletePostText') }
	);
	const open = $derived(Boolean(thread && !thread.post.closed && !thread.post.hidden));
	const canReply = $derived(open && Boolean(account.user?.username) && !busy);
</script>

{#snippet said(words: ForumWords, about?: ForumReply)}
	{#if words.writer}
		{@const name = writerName(words.writer, about ? undefined : thread?.post.request)}
		{@const items = entries(words, about)}
		<PostHead>
			<span class="face"><PersonAvatar person={words.writer} /></span>
			{#if words.writer.username}<AuthorLink {name} />{:else}<b>{name}</b>{/if}
			{#if about && words.writer.username === thread?.post.writer?.username}<span class="tag"
					>{t('forum.asked')}</span
				>{/if}
			<span class="muted"
				>{[agoText(words.at), words.editedAt && t('forum.edited')]
					.filter(Boolean)
					.join(' · ')}</span
			>
			{#snippet tools()}
				{#if about && !kept}<IconButton
						icon="reply"
						label={t('forum.replyTo', { name })}
						disabled={!canReply}
						onclick={() => (form = { kind: 'under', reply: about })}
					/>{/if}
				{#if items.length}<Menu label={t('forum.more', { name })} {items} />{/if}
			{/snippet}
		</PostHead>
		{#if words.hidden}
			<p class="muted hidden">
				<Icon name="hide" />{t('forum.hiddenNote', { count: REPORTS_TO_HIDE })}
			</p>
		{/if}
		<p class="text">
			{#if words.links}<WebText text={words.text} />{:else}{words.text}{/if}
		</p>
	{:else}
		<p class="muted">
			{words.hidden
				? t('forum.hiddenReply')
				: about
					? t('forum.deletedReply')
					: t('forum.deletedPost')}
		</p>
	{/if}
{/snippet}

{#snippet subtitle()}
	{#if thread}{[
			boardName(thread.post.board),
			thread.post.request && requestTag(thread.post.request),
			gameOf(thread.post)
		]
			.filter(Boolean)
			.join(' · ')}{/if}
{/snippet}
{#snippet actions()}
	<IconButton
		icon="reply"
		label={t('forum.reply')}
		disabled={!open || thread?.post.request?.signedOut}
		onclick={toReply}
	/>
	{#if !kept}<IconButton
			icon="share"
			label={t('forum.share')}
			disabled={!thread}
			onclick={() => (sharing = true)}
		/>{/if}
{/snippet}
{#snippet foot()}
	<PageNumbers
		{page}
		{pages}
		size={REPLIES_A_PAGE}
		count={others.length}
		all={t('forum.replyCount', { count: others.length })}
		onTurn={(to) => void turn(to)}
	/>
{/snippet}
{#snippet list(those: readonly ForumReply[])}
	{#each those as each (each.id)}
		<li class:under={each.under && each !== answer} class:settled={each.settled}>
			{#if each.settled}<span class="mark"><Icon name="check" />{t('forum.settled')}</span>{/if}
			{@render said(each, each)}
		</li>
	{/each}
{/snippet}

<svelte:head>
	<title>{thread ? postTitle(thread.post) : t('forum.title')}</title>
</svelte:head>

<Page
	crumbs={[{ label: t('forum.title'), href: forumList.href }]}
	title={thread ? postTitle(thread.post) : t('forum.title')}
	subtitle={mayRead ? subtitle : undefined}
	actions={mayRead ? actions : undefined}
	foot={thread && pages > 1 ? foot : undefined}
>
	<ForumGate {kept}>
		{#if failed}
			<div class="missing">
				<p class="muted">{failed}</p>
				<Button icon="refresh" onclick={() => void load()}>{t('forum.tryAgain')}</Button>
			</div>
		{:else if thread === null}
			<div class="missing">
				<p class="muted">{t('forum.gone')}</p>
				<Button href={forumList.href}>{t('forum.toForum')}</Button>
			</div>
		{:else if !thread}
			<p class="muted">{t('forum.loading')}</p>
		{:else}
			<RequestStatusLine
				post={thread.post}
				{busy}
				onStatus={(status) => void change('status', { status })}
			/>
			<article>{@render said(thread.words)}</article>
			{#if thread.sent}<RequestSentPanel sent={thread.sent} />{/if}
			{#if answers.length}
				<ol class="answer" data-testid="forum-answer">{@render list(answers)}</ol>
			{/if}
			{#if others.length || !answer}
				<h2 bind:this={heading}>
					{answer ? t('forum.otherReplies') : t('forum.replies')}
					<span class="muted">{intl.number(answer ? others.length : thread.post.replies)}</span>
				</h2>
				{#if shown.length}
					<ol data-testid="forum-replies">{@render list(shown)}</ol>
				{:else}<NoneState icon="forum" text={t('none.replies')} />{/if}
			{/if}
			<div class="write" bind:this={writing}>
				{#if thread.post.closed}
					<p class="muted">{t('forum.closed')}</p>
				{:else if thread.post.request?.signedOut}
					<p class="muted">{t('forum.nobodyToAnswer')}</p>
				{:else if thread.post.hidden}
					<p class="muted">{t('forum.hiddenPost')}</p>
				{:else}
					<NeedsUsername signedOut={t('forum.signedOut')} unnamed={t('forum.needsUsername')} />
					<TextField
						label={t('forum.yourReply')}
						bind:value={reply}
						multiline
						rows={3}
						maxlength={MAX_POST_TEXT}
						disabled={!account.user?.username}
					/>
					<Button
						variant="accent"
						disabled={!canReply || reply.trim() === ''}
						onclick={() => void sendReply()}>{t('forum.reply')}</Button
					>
				{/if}
			</div>
		{/if}
	</ForumGate>
</Page>

{#if form}
	{@const { kind, reply: about } = form}
	<ReplyForm
		bind:open={() => form !== undefined, (open) => !open && (form = undefined)}
		title={kind === 'edit'
			? t('forum.editReply')
			: t('forum.replyTo', { name: about.writer?.username ?? '' })}
		start={kind === 'edit' ? about.text : ''}
		place={kind === 'edit' ? undefined : replyPlace(n, kept, about.id)}
		confirmLabel={kind === 'edit' ? undefined : t('forum.reply')}
		{busy}
		onSend={(text) =>
			kind === 'edit'
				? write('edit', { reply: about.id, text })
				: write('reply', { under: about.id, text })}
	/>
{/if}
{#if thread}
	{@const { post, words } = thread}
	<PostForm
		bind:open={editing}
		editing
		{kept}
		fixedKind={post.request?.application}
		start={{
			board: post.board,
			game: post.game,
			title: post.title,
			text: words.text,
			ask: post.request?.ask
		}}
		onSend={async (next) => show(await changeThread(n, kept, 'edit', next))}
	/>
{/if}
<Dialog bind:open={sharing} title={t('forum.shareTitle')}>
	<SharePanel
		url={`${location.origin}${resolve('/forum/[n]', { n: String(n) })}`}
		title={thread ? postTitle(thread.post) : t('forum.title')}
		qrLabel={t('forum.qr')}
		pending={t('forum.loading')}
	/>
</Dialog>
<ConfirmDialog
	bind:open={asking}
	title={question.title}
	description={question.text}
	danger
	onConfirm={() => void confirmed()}
/>
{#if account.admin}<ActSheet bind:this={sheet} onDone={() => void acted()} />{/if}

<style>
	.face {
		display: inline-block;
		width: calc(1.6 * var(--icon-size));
		height: calc(1.6 * var(--icon-size));
	}
	article {
		padding-bottom: var(--space-4);
		border-bottom: var(--card-border);
	}
	article .text {
		font-size: 1.05rem;
	}
	.answer {
		margin-top: var(--space-4);
	}
	h2 {
		margin: var(--space-4) 0 var(--space-2);
		scroll-margin-top: var(--space-6);
		color: var(--heading);
		font-size: 1.1rem;
	}
	ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	li.under {
		margin-inline-start: var(--space-5);
	}
	li.settled {
		border-color: var(--accent-edge);
		background: var(--surface-raised);
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--heading);
		font-weight: 600;
		font-size: 0.85rem;
	}
	.text {
		max-width: 70ch;
		margin: 0;
		line-height: calc(1.5 * var(--line-spacing));
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
	.hidden {
		display: flex;
		align-items: center;
		gap: 0.4em;
		margin-bottom: var(--space-2);
	}
	.tag {
		padding: 0 0.6em;
		border: var(--card-border);
		border-radius: var(--radius-full);
		font-size: 0.8rem;
	}
	.write {
		display: grid;
		justify-items: end;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}
	.write > :global(:not(button)) {
		width: 100%;
	}
	.missing {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
	}
</style>
