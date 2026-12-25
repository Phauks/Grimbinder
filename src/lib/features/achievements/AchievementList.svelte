<script lang="ts">
	import type { AchievementSet } from '#lib/core/achievements/index.ts';
	import AchievementRow from './AchievementRow.svelte';
	import type { MyAchievement } from './my-set.ts';
	import type { ShareCounts } from './share-counts.svelte.ts';

	/**
	 * Achievements, one row each (Trevor, 2026-12-18): a whole `set` as the Library and the
	 * Workshop show it, or `mine`, the Achievements page's choice of what this person has earned
	 * and has still to earn, naming each one's set with `from`,
	 * with the share of people who have it from `counts`.
	 */
	type Props =
		| { set: AchievementSet; mine?: undefined; from?: undefined; counts?: undefined }
		| { set?: undefined; mine: readonly MyAchievement[]; from?: boolean; counts: ShareCounts };

	let { set, mine, from = false, counts }: Props = $props();
</script>

<ul class="list" data-testid="achievement-list">
	{#if mine}
		{#each mine as row (`${row.set.id}/${row.achievement.id}`)}
			<AchievementRow set={row.set} achievement={row.achievement} mine={row} {from} {counts} />
		{/each}
	{:else if set}
		{#each set.achievements as achievement (achievement.id)}
			<AchievementRow {set} {achievement} />
		{/each}
	{/if}
</ul>

<style>
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		container: achievements / inline-size;
	}
</style>
