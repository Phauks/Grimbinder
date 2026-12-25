<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { needsNoStoryteller, playersOfGame, tooFewFor } from './game-choice.ts';

	/**
	 * A game's line in New game's list: its name, whether the app can run it (Trevor, 2026-12-22)
	 * and how many can play it, faded but never locked while too few are in the Room for it, unless
	 * it is the one chosen (Trevor, 2026-12-23).
	 */
	interface Props {
		game: string;
		name: string;
		/** Its name is then the chosen game's, as the drop-down showed it. */
		chosen: boolean;
		/** How many are in the Room; 0 when it can't be known. */
		people?: number;
	}
	let { game, name, chosen, people = 0 }: Props = $props();

	const range = $derived(playersOfGame(game));
</script>

<span class="game-line" class:too-few={!chosen && tooFewFor(game, people)}>
	<span>
		<span data-game-name data-testid={chosen ? 'new-game-game' : undefined}>{name}</span>
		{#if needsNoStoryteller(game)}<span class="no-storyteller">{t('modes.game.noStoryteller')}</span
			>{/if}
	</span>
	{#if range}<span class="count"
			><Icon name="players" /><span aria-hidden="true"
				>{t('modes.game.playerRange', { ...range })}</span
			><span class="visually-hidden">{t('modes.game.playerRangeRead', { ...range })}</span></span
		>{/if}
</span>

<style>
	.game-line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	/* The muted words' colour rather than see-through, which would be too faint to read. */
	.too-few {
		color: var(--on-surface-muted);
	}
	.count {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	.no-storyteller {
		margin-inline-start: var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	@media (max-width: 40rem) {
		.no-storyteller {
			display: block;
			margin-inline-start: 0;
		}
	}
</style>
