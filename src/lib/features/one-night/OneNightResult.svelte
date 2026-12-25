<script lang="ts">
	import type { CardTableView } from '#lib/core/one-night/cards-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { seatList, winLines } from './learned-lines.ts';

	/** Who died and who wins Before Sunup, in the middle of the table at the end. */
	interface Props {
		rules: NightRules;
		end: NonNullable<CardTableView['end']>;
		players: readonly string[];
	}

	let { rules, end, players }: Props = $props();
	const sides = $derived(winLines(rules, end.result));
</script>

<p class="lead" data-testid="died">
	{end.dead.length
		? t('one-night.died', { names: seatList(players, end.dead) })
		: t('one-night.noneDied')}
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
