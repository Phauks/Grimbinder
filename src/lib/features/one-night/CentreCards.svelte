<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** One Night's three centre cards, face down, to choose up to `most` of (the Seer two, the Drunk one). */
	interface Props {
		places: readonly number[];
		chosen: number[];
		most: number;
		onChange: (chosen: number[]) => void;
	}

	let { places, chosen, most, onChange }: Props = $props();

	function toggle(place: number) {
		onChange(
			chosen.includes(place) ? chosen.filter((p) => p !== place) : [...chosen, place].slice(-most)
		);
	}
</script>

<div class="centre" role="group" aria-label={t('one-night.centreCards')}>
	{#each places as place, i (place)}
		<button
			type="button"
			class="back"
			aria-pressed={chosen.includes(place)}
			aria-label={t('one-night.centre', { number: i + 1 })}
			data-testid="centre-card"
			onclick={() => toggle(place)}
		>
			<strong>{i + 1}</strong>
		</button>
	{/each}
</div>

<style>
	.centre {
		display: flex;
		gap: var(--space-3);
		justify-content: center;
	}
	.back {
		display: grid;
		place-content: center;
		width: calc(4 * var(--u));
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
	.back strong {
		font-size: 1.4rem;
	}
	.back[aria-pressed='true'] {
		box-shadow: 0 0 0 0.2rem var(--accent);
	}
</style>
