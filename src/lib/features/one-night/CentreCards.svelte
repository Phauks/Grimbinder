<script lang="ts">
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Before Sunup's three centre cards, face down in the middle of the table: tapped when a turn
	 * asks for them (the Seer two, the Drunk one), and only shown otherwise.
	 */
	interface Props {
		places: readonly number[];
		picks: SeatPicks;
		onpick: (place: number) => void;
	}

	let { places, picks, onpick }: Props = $props();
</script>

<p class="lead">{t('one-night.centreCards')}</p>
<div class="centre" role="group" aria-label={t('one-night.centreCards')}>
	{#each places as place, i (place)}
		<button
			type="button"
			class="back"
			aria-pressed={picks.chosen.includes(place)}
			disabled={!picks.offered.includes(place)}
			aria-label={t('one-night.centre', { number: i + 1 })}
			data-testid="centre-card"
			onclick={() => onpick(place)}
		>
			<strong>{i + 1}</strong>
		</button>
	{/each}
</div>

<style>
	.centre {
		display: flex;
		gap: var(--space-2);
		justify-content: center;
	}
	.back {
		display: grid;
		place-content: center;
		width: calc(3.5 * var(--u));
		min-width: var(--tap-target);
		aspect-ratio: 1;
		border: 0;
		border-radius: 50%;
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: var(--on-surface);
		font: inherit;
		cursor: pointer;
	}
	.back:disabled {
		cursor: default;
	}
	.back strong {
		font-size: 1.4rem;
	}
	.back[aria-pressed='true'] {
		box-shadow: 0 0 0 0.2rem var(--accent);
	}
</style>
