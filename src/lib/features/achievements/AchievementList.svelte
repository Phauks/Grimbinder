<script lang="ts">
	import type { AchievementSet, Earned } from '#lib/core/achievements/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import AchievementMedallion from './AchievementMedallion.svelte';
	import { achievementSets } from './achievement-sets.svelte.ts';
	import { howEarned } from './achievement-text.ts';
	import { setCharacters } from './set-characters.ts';

	/**
	 * A set's achievements, one row each (Trevor, 2026-12-18): the medallion, its name and how it
	 * is earned, as the app words its check. With `mine` (the Profile), each also says when it was
	 * earned with an eye to show it on this player's profile, or how far along it is, or a lock.
	 */
	interface Props {
		set: AchievementSet;
		mine?: {
			earned: readonly Earned[];
			progress: (achievementId: string) => { have: number; need: number };
		};
	}

	let { set, mine }: Props = $props();
	const characters = $derived(setCharacters(set.game));
	const words = $derived({ game: set.game, characters });
	const earnedAt = $derived(new Map(mine?.earned.map((e) => [e.id, e.earnedAt]) ?? []));
</script>

<ul class="list" data-testid="achievement-list">
	{#each set.achievements as achievement (achievement.id)}
		{@const at = earnedAt.get(achievement.id)}
		{@const character = achievement.character ? characters.get(achievement.character) : undefined}
		<li class="row" data-testid="achievement" data-earned={at === undefined ? undefined : ''}>
			<AchievementMedallion {character} earned={!mine || at !== undefined} />
			<span class="what">
				<span class="name">{achievement.name}</span>
				<span class="how">{howEarned(achievement.check, words)}</span>
				{#if achievement.about}<span class="how">{achievement.about}</span>{/if}
				{#if at !== undefined}<span class="how"
						>{t('achievements.earned', { date: intl.date(at, { dateStyle: 'medium' }) })}</span
					>{/if}
			</span>
			{#if mine}
				{@const shown = achievementSets.isShown(set.id, achievement.id)}
				{@const progress = mine.progress(achievement.id)}
				<span class="end">
					{#if at !== undefined}
						<IconButton
							icon={shown ? 'show' : 'hide'}
							label={shown ? t('achievements.shown') : t('achievements.show')}
							aria-pressed={shown}
							onclick={() => achievementSets.setShown(set.id, achievement.id, !shown)}
						/>
					{:else if progress.need > 1}
						<CountBadge count={progress.have} total={progress.need} />
					{:else}
						<span class="lock" title={t('achievements.locked')}><Icon name="lock" /></span>
					{/if}
				</span>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-2);
		padding-inline-start: var(--space-1);
		border-bottom: var(--control-border);
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.name {
		font-weight: 600;
	}
	.how {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.end {
		display: inline-flex;
		align-items: center;
	}
	.lock {
		display: inline-grid;
		place-items: center;
		min-inline-size: var(--tap-target);
		color: var(--on-surface-muted);
	}
</style>
