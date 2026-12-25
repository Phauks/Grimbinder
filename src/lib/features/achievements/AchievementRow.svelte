<script lang="ts">
	import { tick } from 'svelte';
	import type { Achievement, AchievementSet } from '#lib/core/achievements/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import AchievementMedallion from './AchievementMedallion.svelte';
	import { achievementSets } from './achievement-sets.svelte.ts';
	import { howEarned } from './achievement-text.ts';
	import { setCharacters } from './set-characters.ts';

	/**
	 * One achievement (Trevor, 2026-12-18): its medallion, its name and how it is earned, as the
	 * app words its check. With `mine` (the Achievements page) it also says when it was earned,
	 * with an eye to show it on this player's profile, or how far along it is, or has a lock. A
	 * hidden one says nothing of itself until it's earned or the player presses Reveal (Trevor,
	 * 2026-12-24).
	 */
	interface Props {
		set: AchievementSet;
		achievement: Achievement;
		mine?: { at?: number; have: number; need: number };
		/** Names its set, in a list of several sets. */
		from?: boolean;
	}

	let { set, achievement, mine, from = false }: Props = $props();
	const characters = $derived(setCharacters(set.game));
	const at = $derived(mine?.at);
	const secret = $derived(achievementSets.isSecret(set.id, achievement, at !== undefined));
	const character = $derived(
		achievement.character && !secret ? characters.get(achievement.character) : undefined
	);
	const shown = $derived(achievementSets.isShown(set.id, achievement.id));

	let row = $state<HTMLElement>();
	async function reveal() {
		achievementSets.reveal(set.id, achievement.id);
		// The button is gone: the keyboard and a screen reader go on from what it revealed.
		await tick();
		row?.focus();
	}
</script>

<li
	class="row"
	data-testid="achievement"
	data-earned={at === undefined ? undefined : ''}
	data-secret={secret ? '' : undefined}
	tabindex="-1"
	bind:this={row}
>
	<AchievementMedallion {character} earned={!secret && (!mine || at !== undefined)} />
	<span class="what">
		<span class="line">
			<span class="name">{secret ? t('achievements.hidden') : achievement.name}</span>
			{#if from}<span class="how">{set.name}</span>{/if}
		</span>
		{#if secret}
			<span class="how">{t('achievements.hiddenHow')}</span>
		{:else}
			<span class="how">{howEarned(achievement.check, { game: set.game, characters })}</span>
			{#if achievement.about}<span class="how">{achievement.about}</span>{/if}
		{/if}
	</span>
	{#if secret}
		<span class="reveal">
			<Button variant="quiet" onclick={reveal}>{t('achievements.reveal')}</Button>
		</span>
	{:else if mine}
		<span class="status">
			{#if at !== undefined}
				<span class="got"
					><Icon name="check" />{t('achievements.earned', {
						date: intl.date(at, { dateStyle: 'medium' })
					})}</span
				>
			{:else if mine.need > 1}
				<span class="part"
					><CountBadge plain count={mine.have} total={mine.need} /><Meter
						have={mine.have}
						of={mine.need}
					/></span
				>
			{:else}
				<span class="lock" title={t('achievements.locked')}><Icon name="lock" /></span>
			{/if}
		</span>
		<span class="eye">
			{#if at !== undefined}
				<IconButton
					icon={shown ? 'show' : 'hide'}
					label={shown ? t('achievements.shown') : t('achievements.show')}
					aria-pressed={shown}
					onclick={() => achievementSets.setShown(set.id, achievement.id, !shown)}
				/>
			{/if}
		</span>
	{/if}
</li>

<style>
	.row {
		--medallion-size: calc(3.5 * var(--u));
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto var(--tap-target);
		align-items: center;
		gap: var(--space-1) var(--space-3);
		min-block-size: calc(var(--tap-target) + 2 * var(--space-2));
		padding-block: var(--space-2);
		padding-inline-start: var(--space-1);
		border-bottom: var(--control-border);
	}
	/* Only a revealed row takes focus, and only from its own button. */
	.row:focus {
		outline: none;
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
	}
	.name {
		font-weight: 600;
	}
	.how {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.reveal {
		grid-column: 3 / -1;
		justify-self: end;
	}
	.status {
		font-size: 0.9em;
	}
	.got {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--heading);
	}
	.part {
		display: grid;
		gap: var(--space-1);
		inline-size: 6rem;
		justify-items: end;
	}
	.part > :global(.meter) {
		justify-self: stretch;
	}
	.lock {
		display: inline-grid;
		color: var(--on-surface-muted);
	}
	/* A narrow list: when it was earned, or how far along it is, goes under the words. */
	@container achievements (max-width: 34rem) {
		.row > :global(.medallion) {
			grid-row: 1 / span 2;
			align-self: start;
		}
		.status {
			grid-area: 2 / 2;
		}
		.part {
			justify-items: start;
		}
		.status:has(.lock) {
			grid-area: 1 / 4 / span 2;
			justify-self: center;
		}
		.eye {
			grid-area: 1 / 4 / span 2;
		}
		.reveal {
			grid-area: 1 / 3 / auto / -1;
		}
	}
</style>
