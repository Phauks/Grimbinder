<script lang="ts">
	import { MAX_RATING } from '#lib/core/feedback/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { RoomPlayer } from './player.svelte.ts';
	import { rateGame } from './rate-game.svelte.ts';

	/**
	 * Five stars over the board once the game ends (Trevor, 2026-12-23, option A: "Need to
	 * better show for player feedback after"), until one is tapped and sent, or the card is
	 * closed. A star opens the Game over sheet with that rating filled in. It floats over the
	 * screen (PaneScreen's notice), so nothing moves as it comes and goes, and the status box
	 * still opens the sheet afterwards.
	 */
	let { player }: { player: RoomPlayer } = $props();

	const gameId = $derived(player.view?.endedGameId);
	const shown = $derived(
		!!gameId &&
			player.status === 'open' &&
			!player.view?.feedback &&
			!rateGame.open &&
			!rateGame.wasAsked(gameId)
	);
	const stars = Array.from({ length: MAX_RATING }, (_, i) => i + 1);
</script>

{#if shown && gameId}
	<section class="card" aria-labelledby="rate-card-title" data-testid="rate-card">
		<div class="head">
			<h2 id="rate-card-title">{t('room.feedback.ask')}</h2>
			<IconButton
				icon="close"
				label={t('common.close')}
				onclick={() => rateGame.doneAsking(gameId)}
			/>
		</div>
		<div class="stars">
			{#each stars as star (star)}
				<button
					type="button"
					aria-label={t('room.feedback.star', { number: star })}
					aria-haspopup="dialog"
					onclick={() => rateGame.start(star)}>★</button
				>
			{/each}
		</div>
	</section>
{/if}

<style>
	.card {
		box-sizing: border-box;
		inline-size: min(100%, calc(26 * var(--u)));
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: 0.0625rem solid var(--accent);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
		color: var(--on-surface);
		box-shadow: var(--shadow);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.15rem;
	}
	.stars {
		display: flex;
	}
	button {
		flex: 1;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		/* Not `background: none`: that would reset the shared hover tint (base.css). */
		background-color: transparent;
		color: var(--on-surface-muted);
		font-size: 2.2rem;
		line-height: 1;
		touch-action: manipulation;
		cursor: pointer;
	}
</style>
