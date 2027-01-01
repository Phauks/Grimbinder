<script lang="ts">
	import type { CharacterLookup, Game, SeatId } from '#lib/core/model/index.ts';
	import { nominationBy, nominationLog } from '#lib/core/rules/day/nomination-log.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import type { EndedGame } from '#lib/features/board/game-progress.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import NominationLog from '#lib/features/nomination-vote/NominationLog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import EndedLine from './EndedLine.svelte';
	import { itemSeats } from './history.ts';
	import HistoryLine from './HistoryLine.svelte';
	import type { StoryStage } from './story.ts';

	/**
	 * A finished game told night by night and day by day (Trevor, 2026-12-23), once the
	 * Storyteller has shared the grimoire with its History: who won, each day's nominations and
	 * votes, and everything else that happened, with every character shown.
	 */
	interface Props {
		game: Game;
		characters: CharacterLookup;
		/** Newest first (`gameStory`). */
		stages: readonly StoryStage[];
		ended?: Partial<Pick<EndedGame, 'winner' | 'reason'>>;
	}
	let { game, characters, stages, ended }: Props = $props();

	let chosen = $state<SeatId[]>([]);
	const shown = $derived(
		stages.map((stage) => ({
			...stage,
			title: phaseText(stage.phase),
			nominations: stage.day
				? nominationLog(stage.day).filter((n) => nominationBy(n, chosen)).length
				: 0,
			lines: stage.lines.filter(
				(line) => !chosen.length || itemSeats(line).some((id) => chosen.includes(id))
			)
		}))
	);
</script>

<div class="story" data-testid="game-story">
	<div class="filter">
		<Select
			label={t('player.history.filter')}
			hideLabel
			multiple
			values={chosen}
			onValuesChange={(v) => (chosen = v)}
			placeholder={t('player.history.everyone')}
			options={game.seating.map((id) => ({ value: id, label: seatName(game, id) }))}
			>{#snippet item(option)}<SeatBadge
					{game}
					{characters}
					seatId={option.value}
					interactive={false}
				/>{/snippet}</Select
		>
	</div>
	{#if ended?.winner}<EndedLine
			ended={{ winner: ended.winner, reason: ended.reason }}
			{characters}
		/>{/if}
	{#each shown as { title, day, nominations, lines } (title)}
		<Collapsible {title} count={nominations + lines.length}>
			{#if day && nominations}<NominationLog {game} {characters} {day} about={chosen} />{/if}
			<ol class:after={nominations > 0}>
				{#each lines as line (line.cursor)}
					<li><HistoryLine parts={line.parts} {characters} /></li>
				{:else}{#if !nominations}<NoneState
							as="li"
							icon="history"
							text={t('none.changes')}
						/>{/if}{/each}
			</ol>
		</Collapsible>
	{:else}<NoneState icon="history" text={t('none.changes')} fill />{/each}
</div>

<style>
	.story {
		display: grid;
		gap: var(--space-2);
	}
	/* One fixed row, so filtering never moves the list (Trevor). */
	.filter {
		display: flex;
		align-items: center;
		height: calc(var(--tap-target) + var(--space-2));
		border-bottom: var(--border-width) solid var(--border);
	}
	.filter > :global(*) {
		flex: 1;
		min-width: 0;
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		box-sizing: border-box;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-2);
		line-height: 1.9;
	}
	li + li,
	.after li:first-child {
		border-top: var(--border-width) solid var(--border);
	}
</style>
