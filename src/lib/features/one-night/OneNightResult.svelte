<script lang="ts">
	import type { OneNightTableView } from '#lib/core/one-night/one-night-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** Who died and who wins One Night, in the middle of the table at the end. */
	interface Props {
		end: NonNullable<OneNightTableView['end']>;
		players: readonly string[];
	}

	let { end, players }: Props = $props();
	const names = (seats: readonly number[]) => seats.map((s) => players[s] ?? '').join(', ');
	const sides = $derived<string[]>(
		end.result.sides.length
			? end.result.sides.map((side) => t(`one-night.side.${side}`))
			: [t('one-night.side.none')]
	);
</script>

<p class="lead" data-testid="died">
	{end.dead.length ? t('one-night.died', { names: names(end.dead) }) : t('one-night.noneDied')}
</p>
<div class="sides" data-testid="sides">
	{#each sides as side (side)}<p class="who">{side}</p>{/each}
</div>

<style>
	.sides {
		display: grid;
		gap: var(--space-1);
	}
</style>
