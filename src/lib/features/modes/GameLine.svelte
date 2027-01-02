<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { categoriesOf, needsNoStoryteller, playersOfGame, tooFewFor } from './game-choice.ts';
	import GamePicture from './GamePicture.svelte';

	/**
	 * A game's line in New game's list: its picture and name, how many can play it, its category and
	 * whether the app can run it (Trevor, 2026-12-22), faded but never locked while too few are in
	 * the Room for it, unless it is the one chosen (Trevor, 2026-12-23).
	 */
	interface Props {
		game: string;
		name: string;
		chosen: boolean;
		/** How many are in the Room; 0 when it can't be known. */
		people?: number;
	}
	let { game, name, chosen, people = 0 }: Props = $props();

	const range = $derived(playersOfGame(game));
	const about = $derived(
		[categoriesOf(game)[0], needsNoStoryteller(game) && t('modes.game.noStoryteller')]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<span class="game-line" class:too-few={!chosen && tooFewFor(game, people)}>
	<span class="thumb"><GamePicture {game} /></span>
	<span class="words">
		<span class="first">
			<span class="name" data-game-name>{name}</span>
			{#if range}<span class="count"
					><Icon name="players" /><span aria-hidden="true"
						>{t('modes.game.playerRange', { ...range })}</span
					><span class="visually-hidden">{t('modes.game.playerRangeRead', { ...range })}</span
					></span
				>{/if}
		</span>
		<span class="about">{about}</span>
	</span>
</span>

<style>
	.game-line {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.thumb {
		flex: none;
		width: 4.5rem;
		overflow: hidden;
		border-radius: var(--radius-sm);
	}
	.words {
		flex: 1;
		display: grid;
		min-width: 0;
	}
	.first {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.name,
	.about {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.about {
		min-height: 1lh;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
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
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
	}
</style>
