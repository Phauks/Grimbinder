<script lang="ts">
	import {
		FORUM_BOARDS,
		MAX_POST_TEXT,
		MAX_POST_TITLE,
		type ForumBoard,
		type ForumPostRequest
	} from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import NeedsUsername from '#lib/features/workshop/NeedsUsername.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { boardOptions, gameOptions } from './forum-text.ts';

	/** Writes a post, or changes one's own (`start`). Its words stay if sending fails. */
	interface Props {
		open: boolean;
		/** What the fields begin with; a board alone for a new post. */
		start: Partial<ForumPostRequest>;
		editing?: boolean;
		/** Sends it; throws what went wrong. */
		onSend: (post: ForumPostRequest) => Promise<void>;
	}
	let { open = $bindable(), start, editing = false, onSend }: Props = $props();

	const ANY = 'any';
	let board = $state<ForumBoard>('general');
	let game = $state(ANY);
	let title = $state('');
	let text = $state('');
	let busy = $state(false);

	// Filled each time it opens; what was typed goes only once it is sent or closed.
	$effect.pre(() => {
		if (!open) return;
		board = start.board ?? 'general';
		game = start.game ?? ANY;
		title = start.title ?? '';
		text = start.text ?? '';
	});

	const boards = $derived(
		boardOptions(FORUM_BOARDS.filter((each) => each !== 'news' || account.admin))
	);
	const ok = $derived(
		Boolean(account.user?.username) && !busy && title.trim() !== '' && text.trim() !== ''
	);

	async function send() {
		if (!ok) return;
		busy = true;
		try {
			await onSend({
				board,
				title: title.trim(),
				text: text.trim(),
				...(game !== ANY && { game })
			});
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
		<NeedsUsername signedOut={t('forum.signedOut')} unnamed={t('forum.needsUsername')} />
		<div class="two">
			<Select
				label={t('forum.board')}
				value={board}
				options={boards}
				onChange={(value) => (board = value)}
			/>
			<Select
				label={t('forum.game')}
				value={game}
				options={[{ value: ANY, label: t('forum.game.any') }, ...gameOptions()]}
				onChange={(value) => (game = value)}
			/>
		</div>
		<TextField label={t('forum.postTitle')} bind:value={title} maxlength={MAX_POST_TITLE} />
		<TextField
			label={t('forum.postText')}
			bind:value={text}
			multiline
			rows={6}
			maxlength={MAX_POST_TEXT}
		/>
		<p>{t('forum.public')}</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void send()}
			disabled={!ok}
			confirmLabel={editing ? undefined : t('forum.post')}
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
