<script lang="ts">
	import { untrack } from 'svelte';
	import {
		ACCOLADES,
		MAX_COMMENT_LENGTH,
		emptyFeedback,
		hasFeedback,
		toggleAccolade,
		type GameFeedback
	} from '#lib/core/feedback/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { RoomPlayer } from './player.svelte.ts';
	import AccoladeBadge from './AccoladeBadge.svelte';
	import StarInput from './StarInput.svelte';
	import { rateGame } from './rate-game.svelte.ts';
	import GameResult from './GameResult.svelte';

	/**
	 * The Game over sheet (Trevor, 2026-11-12, plan R4 option A): this phone's result with
	 * Share result on top (GameResult), then the player's feedback (Trevor, 2026-10-20): a
	 * rating of the game and one of the Storyteller (2026-12-23), accolades for the Storyteller and a comment, anonymous unless they
	 * turn it off. It opens from Game over and starts from what this phone last sent; Send
	 * replaces it.
	 */
	interface Props {
		player: RoomPlayer;
		open: boolean;
	}

	let { player, open = $bindable() }: Props = $props();

	/**
	 * What this sheet sent last, and for which game: the room's answer takes a moment, and until
	 * then the view still has what came before (reopened at once, the sheet looked unsent).
	 */
	let sent: { gameId?: string; feedback: GameFeedback } | undefined;
	const lastSent = () =>
		sent && sent.gameId === player.view?.endedGameId ? sent.feedback : player.view?.feedback;

	let draft = $state<GameFeedback>(emptyFeedback());
	// Only on opening: the room sends every phone a new view whenever anyone in it acts (another
	// player sending theirs too), and following the view here wiped what was being entered.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			draft = structuredClone($state.snapshot(lastSent())) ?? emptyFeedback();
			// The star tapped over the board (RateCard).
			if (rateGame.first !== undefined) draft.rating = rateGame.first;
		});
	});

	const offline = $derived(player.status !== 'open' || !player.view?.endedGameId);

	function send(event: SubmitEvent) {
		event.preventDefault();
		const comment = draft.comment?.trim();
		const feedback: GameFeedback = { ...$state.snapshot(draft), comment: comment || undefined };
		if (!comment) delete feedback.comment;
		if (!player.sendFeedback(feedback)) return;
		const gameId = player.view?.endedGameId;
		sent = { gameId, feedback };
		if (gameId) rateGame.doneAsking(gameId);
		open = false;
	}
</script>

<Dialog bind:open title={t('room.feedback.title')}>
	<form onsubmit={send} data-testid="feedback-sheet">
		<GameResult {player} {open} />
		<StarInput
			legend={t('room.feedback.theGame')}
			bind:rating={draft.rating}
			star={(number) => t('room.feedback.star', { number })}
			testid="feedback-rating"
		/>
		<StarInput
			legend={t('room.feedback.theHost')}
			bind:rating={draft.storyteller}
			star={(number) => t('room.feedback.starHost', { number })}
			hint={t('room.feedback.hostHint')}
			testid="feedback-storyteller"
		/>
		<fieldset>
			<legend>{t('room.feedback.accolades')}</legend>
			<div class="accolades">
				{#each ACCOLADES as accolade (accolade.id)}
					<AccoladeBadge
						id={accolade.id}
						pressed={draft.accolades.includes(accolade.id)}
						onclick={() => (draft = toggleAccolade(draft, accolade.id))}
					/>
				{/each}
			</div>
		</fieldset>
		<TextField
			label={t('room.feedback.comment')}
			bind:value={() => draft.comment ?? '', (v) => (draft.comment = v)}
			multiline
			rows={3}
			maxlength={MAX_COMMENT_LENGTH}
		/>
		<Toggle
			label={t('room.feedback.anonymous')}
			checked={draft.anonymous}
			onChange={(on) => (draft.anonymous = on)}
		/>
		<ModalActions
			onCancel={() => (open = false)}
			submit
			disabled={offline || !hasFeedback(draft)}
			confirmLabel={t('room.feedback.send')}
		/>
	</form>
</Dialog>

<style>
	form {
		display: grid;
		gap: var(--space-3);
		/* The pinned buttons reach the dialog's edge, so nothing scrolls into view under them. */
		--modal-actions-inset: var(--space-4);
		margin-bottom: calc(-1 * var(--space-4)); /* overlap-ok: over the dialog's own padding */
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--space-1);
	}
	.accolades {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3) var(--space-2);
	}
</style>
