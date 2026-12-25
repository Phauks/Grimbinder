<script lang="ts">
	import { resolve } from '$app/paths';
	import { arrivedGames } from '#lib/features/game/sync/arrived-games.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import AchievementMedallion from './AchievementMedallion.svelte';
	import { achievementSets } from './achievement-sets.svelte.ts';
	import { MyAchievements } from './my-achievements.svelte.ts';
	import { setCharacters } from './set-characters.ts';

	/**
	 * The Profile's Achievements (Trevor, 2026-12-24: "profile can have it"): the ones this player
	 * shows on their profile, then the way to the Achievements page, where they choose them.
	 */
	let {
		onleave
	}: { /** Called as the page opens, to close the dialog it is in. */ onleave?: () => void } =
		$props();

	const mine = new MyAchievements();
	$effect(() => {
		void arrivedGames.count;
		mine.load();
	});
	const shown = $derived(
		achievementSets.profile.map((achievement) => ({
			...achievement,
			picture: achievement.character
				? setCharacters(achievement.game).get(achievement.character)
				: undefined
		}))
	);
</script>

<div class="achievements" data-testid="profile-achievements">
	{#if shown.length}
		<ul>
			{#each shown as { name, picture }, i (i)}
				<li><AchievementMedallion character={picture} />{name}</li>
			{/each}
		</ul>
	{/if}
	<a href={resolve('/achievements')} onclick={onleave}>
		<Icon name="achievement" />
		<span>{t('achievements.all')}</span>
		<CountBadge count={mine.earned} total={mine.total} />
		<Icon name="forward" />
	</a>
</div>

<style>
	.achievements {
		--medallion-size: calc(3 * var(--u));
		display: grid;
		gap: var(--space-3);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-3);
		min-block-size: var(--tap-target);
		padding-inline: var(--space-3);
		border: var(--control-border);
		border-radius: var(--radius-md);
		color: inherit;
		text-decoration: none;
	}
</style>
