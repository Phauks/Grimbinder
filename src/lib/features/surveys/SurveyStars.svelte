<script lang="ts">
	import { STARS } from '#lib/core/surveys/questions.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** Five whole stars across the card, one press each, with a word under the first and the last. */
	interface Props {
		value?: number;
		low: string;
		high: string;
		label: string;
		onPick: (stars: number) => void;
	}
	let { value = 0, low, high, label, onPick }: Props = $props();
	const stars = Array.from({ length: STARS }, (_, i) => i + 1);
</script>

<div class="stars" role="group" aria-label={label}>
	{#each stars as star (star)}
		<button
			type="button"
			class:on={star <= value}
			aria-label={t('surveys.star', { count: star })}
			aria-pressed={star === value}
			onclick={() => onPick(star)}>★</button
		>
	{/each}
</div>
{#if low || high}<div class="ends"><span>{low}</span><span>{high}</span></div>{/if}

<style>
	.stars {
		display: flex;
	}
	button {
		flex: 1;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface-muted);
		font-size: 2.2rem;
		line-height: 1;
		touch-action: manipulation;
		cursor: pointer;
	}
	.on {
		color: var(--accent);
	}
	@media (hover: hover) {
		/* Every star up to the one pointed at. */
		.stars:hover button {
			color: var(--accent);
		}
		.stars button:hover ~ button {
			color: var(--on-surface-muted);
		}
	}
	.ends {
		display: flex;
		justify-content: space-between;
		padding: 0 var(--space-2);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
