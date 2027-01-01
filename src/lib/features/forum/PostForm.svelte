<script lang="ts">
	import { tick, untrack } from 'svelte';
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
	import { keepPost, keptPost } from './forum-words.ts';
	import { RequestDraft, type SentRequest } from './request-draft.svelte.ts';
	import RequestParts from './RequestParts.svelte';

	/**
	 * Writes a post, or changes one's own (`start`). A new post's words are kept until it is sent
	 * (forum-words.ts), and its button shows what is still missing. On the App requests board it is a request (RequestDraft), which can be kept from the forum.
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

	/** Kept until it is sent: a new post, unless something else wrote its start. */
	const keeps = $derived(!editing && !start.title);
	/** Its button was pressed with a field still empty, which is marked then. */
	let pressed = $state(false);
	let fields = $state<HTMLElement>();

	// Filled each time it opens.
	$effect.pre(() => {
		if (!open) return;
		board = start.board ?? 'general';
		game = start.game ?? ANY;
		const { ask, title, text } = start;
		untrack(() => {
			draft.begin({ ...(ask && { kind: KIND_OF[ask] }), title, body: text });
			pressed = false;
			const kept = keeps ? keptPost() : undefined;
			if (kept) {
				board = kept.board;
				game = kept.game ?? ANY;
				draft.ask = kept.ask;
				draft.title = kept.title;
				draft.text = kept.text;
			}
			if (!editing) void problemDetails().then((details) => (draft.details = details));
		});
	});

	$effect(() => {
		if (!open || !keeps) return;
		const { ask, title, text } = draft;
		keepPost({ board, game: game === ANY ? undefined : game, ask, title, text });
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
	/** Nothing but words may be missing for its button to work. */
	const may = $derived(!busy && ((asks && draft.private) || Boolean(account.user?.username)));

	async function send() {
		if (!may) return;
		if (!draft.ready) {
			pressed = true;
			await tick();
			fields?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			return;
		}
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
			if (keeps) keepPost(undefined);
			open = false;
		} catch (e) {
			toast(t('forum.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={editing ? t('forum.editPost') : t('forum.new')}>
	<div class="form" bind:this={fields}>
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
		<TextField
			label={t('forum.postTitle')}
			bind:value={draft.title}
			maxlength={MAX_POST_TITLE}
			required
			invalid={pressed && !draft.title.trim()}
		/>
		<TextField
			label={t(asks ? 'forum.requestText' : 'forum.postText')}
			bind:value={draft.text}
			multiline
			rows={asks ? 4 : 6}
			maxlength={MAX_POST_TEXT}
			required
			invalid={pressed && !draft.text.trim()}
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
			disabled={!may}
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
