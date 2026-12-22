<script lang="ts">
	import { PLAYER_INKS } from '#lib/core/scratch/scratch.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Who draws, in what order and in which ink, the one drawing now marked. In a narrow place
	 * the names run on in lines; in a wide one (`.side` beside a computer's drawing) they are a
	 * list that says who has drawn this lap.
	 */
	interface Props {
		players: readonly string[];
		/** The seats that draw, in the order they draw. */
		artists: readonly number[];
		/** How many lines are drawn so far. */
		drawn: number;
		/** The drawing goes on: someone is next. */
		drawing?: boolean;
	}

	let { players, artists, drawn, drawing = true }: Props = $props();
	const ink = (seat: number) => `var(--scratch-player-${(seat % PLAYER_INKS.length) + 1})`;
	const now = $derived(drawing ? drawn % artists.length : -1);
</script>

<ol class="inks" aria-label={t('word-games.players')}>
	{#each artists as seat, i (seat)}
		<li aria-current={i === now ? 'step' : undefined}>
			<span class="ink" style:background={ink(seat)}></span>
			<span class="name">{players[seat]}</span>
			<span class="state"
				>{i === now ? t('word-games.stateDrawing') : i < now ? t('word-games.stateDrew') : ''}</span
			>
		</li>
	{/each}
</ol>

<style>
	.inks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-full);
		color: var(--on-surface-muted);
	}
	li[aria-current] {
		color: var(--on-surface);
		box-shadow: var(--button-ring);
	}
	.ink {
		width: 0.9em;
		height: 0.9em;
		border-radius: var(--radius-full);
	}
	.state {
		display: none;
	}
	@container drawing-table (min-width: 48rem) {
		.inks {
			flex-direction: column;
			flex-wrap: nowrap;
		}
		.name {
			flex: 1;
		}
		.state {
			display: inline;
			font-size: 0.9em;
			color: var(--on-surface-muted);
		}
	}
</style>
