<script lang="ts">
	import { untrack } from 'svelte';
	import {
		FORUM_BOARDS,
		MAX_POST_TEXT,
		MAX_POST_TITLE,
		type ForumBoard,
		type ForumPostRequest
	} from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { problemDetails } from '#lib/features/errors/report-with-diagnostics.ts';
	import { KIND_OF } from '#lib/core/protocol/reports/reports-protocol.ts';
	import NeedsUsername from '#lib/features/workshop/NeedsUsername.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { askOptions, boardOptions, gameOptions } from './forum-text.ts';
	import { RequestDraft, type SentRequest } from './request-draft.svelte.ts';
	import RequestParts from './RequestParts.svelte';

	/**
	 * Writes a post, or changes one's own (`start`). Its words stay if sending fails. On the App
	 * requests board it is a request (RequestDraft), which can be kept from the forum.
	 */
	interface Props {
		open: boolean;
		/** What the fields begin with; a board alone for a new post. */
		start: Partial<ForumPostRequest>;
		editing?: boolean;
		/** Editing a request only its writer and the admins read. */
		kept?: boolean;
		/** Editing an application to help, which stays one: nothing to pick it from. */
		fixedKind?: boolean;
		/** One more thing to know before posting, after who can read it. */
		note?: string;
		/** Sends it; throws what went wrong, and `false` keeps the form open. */
		onSend: (post: ForumPostRequest) => Promise<void | false>;
		/** A new request was sent. */
		onRequest?: (sent: SentRequest) => void;
	}
	let {
		open = $bindable(),
		start,
		editing = false,
		kept = false,
		fixedKind = false,
		note = '',
		onSend,
		onRequest
	}: Props = $props();

	const ANY = 'any';
	let board = $state<ForumBoard>('general');
	let game = $state(ANY);
	let busy = $state(false);
	/** Its words, on any board. */
	const draft = new RequestDraft();
	const asks = $derived(board === 'requests');

	// Filled each time it opens; what was typed goes only once it is sent or closed.
	$effect.pre(() => {
		if (!open) return;
		board = start.board ?? 'general';
		game = start.game ?? ANY;
		const { ask, title, text } = start;
		untrack(() => {
			draft.begin({ ...(ask && { kind: KIND_OF[ask] }), title, body: text });
			if (!editing) void problemDetails().then((details) => (draft.details = details));
		});
	});

	// A post stays on App requests, or off it: a request keeps more than a post.
	const boards = $derived(
		boardOptions(
			FORUM_BOARDS.filter((each) =>
				each === 'news'
					? account.admin
					: !editing || (each === 'requests') === (start.board === 'requests')
			)
		)
	);
	const ok = $derived(draft.ready && !busy && (asks || Boolean(account.user?.username)));

	async function send() {
		if (!ok) return;
		busy = true;
		try {
			if (asks && !editing) {
				const sent = await draft.send();
				if (!sent) return;
				onRequest?.(sent);
			} else {
				const sent = await onSend({
					board,
					title: draft.title.trim(),
					text: draft.text.trim(),
					...(asks ? { ask: draft.ask } : game !== ANY && { game })
				});
				if (sent === false) return;
			}
			open = false;
		} catch (e) {
			toast(t('forum.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={editing ? t('forum.editPost') : t('forum.new')}>
	<div class="form">
		{#if !asks}
			<NeedsUsername signedOut={t('forum.signedOut')} unnamed={t('forum.needsUsername')} />
		{/if}
		<div class="two">
			<Select
				label={t('forum.board')}
				value={board}
				options={boards}
				disabled={editing && asks}
				onChange={(value) => (board = value)}
			/>
			{#if asks}
				<Select
					label={t('forum.ask')}
					value={draft.ask}
					options={fixedKind
						? [{ value: draft.ask, label: t('forum.askTag.apply') }]
						: askOptions()}
					disabled={fixedKind}
					onChange={(value) => (draft.ask = value)}
				/>
			{:else}
				<Select
					label={t('forum.game')}
					value={game}
					options={[{ value: ANY, label: t('forum.game.any') }, ...gameOptions()]}
					onChange={(value) => (game = value)}
				/>
			{/if}
		</div>
		<TextField label={t('forum.postTitle')} bind:value={draft.title} maxlength={MAX_POST_TITLE} />
		<TextField
			label={t('forum.postText')}
			bind:value={draft.text}
			multiline
			rows={asks ? 4 : 6}
			maxlength={MAX_POST_TEXT}
		/>
		{#if asks && !editing}
			<RequestParts {draft} onLeave={() => (open = false)} />
		{:else if !kept}
			<p>{t('forum.public')} {note}</p>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void send()}
			disabled={!ok}
			confirmLabel={editing ? undefined : asks && draft.private ? t('forum.send') : t('forum.post')}
		/>
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.two {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
