<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * The clue order round the table: who has said their word, whose turn it is now, and who is
	 * still to come; a player voted out stays in place, marked Out, so the list never moves.
	 */
	interface Props {
		turns: readonly { name: string; state: 'said' | 'now' | 'next' | 'out' }[];
	}

	let { turns }: Props = $props();
</script>

<ol class="turns" data-testid="word-game-turns">
	{#each turns as turn, i (i)}
		<li class={turn.state}>
			<span class="n">{i + 1}</span>
			<span><PlayerBadge name={turn.name} /></span>
			<span class="state"
				>{turn.state === 'said'
					? t('word-games.said')
					: turn.state === 'now'
						? t('word-games.now')
						: turn.state === 'out'
							? t('word-games.out')
							: ''}</span
			>
		</li>
	{/each}
</ol>

<style>
	.turns {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
		font-size: 1.3rem;
	}
	li {
		display: grid;
		grid-template-columns: 2rem 1fr auto;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.said,
	.out {
		opacity: 0.6;
	}
	.now {
		box-shadow: inset 0 0 0 0.15rem var(--accent);
	}
	.n,
	.state {
		color: var(--on-surface-muted);
	}
</style>
