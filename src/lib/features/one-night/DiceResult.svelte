<script lang="ts">
	import type { DiceTableView } from '#lib/core/one-night/dice-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { seatList, winLines } from './learned-lines.ts';

	/** Who got the most votes and who wins The Pie Thief, in the middle of the table at the end. */
	interface Props {
		rules: NightRules;
		end: NonNullable<DiceTableView['end']>;
		players: readonly string[];
	}

	let { rules, end, players }: Props = $props();
	const sides = $derived(winLines(rules, end.result));
</script>

<p class="lead" data-testid="most-voted">
	{t('one-night.mostVoted', { names: seatList(players, end.most) })}
</p>
<div data-testid="sides">
	{#each sides as side (side)}<p class="who">{side}</p>{/each}
</div>
