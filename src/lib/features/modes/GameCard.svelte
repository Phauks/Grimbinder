<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { playersOfGame } from './game-choice.ts';
	import GamePicture from './GamePicture.svelte';

	/** A game like the one shown, to open in its place: its picture, name and players. */
	interface Props {
		game: string;
		name: string;
		onclick: () => void;
	}
	let { game, name, onclick }: Props = $props();
	const range = $derived(playersOfGame(game));
</script>

<button type="button" class="card" {onclick}>
	<GamePicture {game} />
	<span class="text">
		<span class="name">{name}</span>
		<span class="players"
			>{#if range}<Icon name="players" /><span aria-hidden="true"
					>{t('modes.game.playerRange', { ...range })}</span
				><span class="visually-hidden">{t('modes.game.playerRangeRead', { ...range })}</span
				>{/if}</span
		>
	</span>
</button>

<style>
	.card {
		display: block;
		width: 100%;
		padding: 0;
		overflow: hidden;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		font: inherit;
		text-align: start;
		cursor: pointer;
		touch-action: manipulation;
	}
	@media (hover: hover) and (pointer: fine) {
		.card:hover {
			border-color: var(--heading);
		}
	}
	.text {
		display: grid;
		padding: var(--space-2) var(--space-3);
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}
	.players {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 1.4em;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
