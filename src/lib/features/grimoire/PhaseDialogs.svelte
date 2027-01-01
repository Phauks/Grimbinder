<!--
	The questions the board asks before the game moves on (phase-flow.svelte.ts): Start game
	with setup reminders or a starting alignment left, End night, a slow game's day or night
	ending early, and the day's Execution.
-->
<script lang="ts">
	import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import ReminderTokenRow from '#lib/features/board/ReminderTokenRow.svelte';
	import EndStageConfirm from '#lib/features/day/EndStageConfirm.svelte';
	import ExecutionDialog from '#lib/features/day/ExecutionDialog.svelte';
	import type { PhaseFlow } from '#lib/features/grimoire/phase-flow.svelte.ts';
	import AidMenu from '#lib/features/settings/AidMenu.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { dayLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { notLooked } from '#lib/features/room/show-characters.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { placingAlignment } from './board.ts';

	interface Props {
		flow: PhaseFlow;
		game: Game;
		characters: CharacterLookup;
		/** Start game not yet tapped: the day's Execution warns (Trevor, 2026-11-01). */
		notStarted?: boolean;
	}

	let { flow, game, characters, notStarted = false }: Props = $props();

	/** Those Start game asked about who still haven't looked: a name goes as its player looks. */
	const looking = $derived.by(() => {
		if (!flow.startAskOpen) return flow.unseen;
		const left = notLooked(game, characters);
		return flow.unseen.filter((seatId) => left.includes(seatId));
	});
</script>

<EndStageConfirm />

<ConfirmDialog
	bind:open={flow.startAskOpen}
	title="Start the game?"
	onConfirm={() => flow.beginGame()}
>
	{#if flow.noCharacter.length > 0}
		<p class="ask-note">{t('day.startNoCharacter')}</p>
		<!-- Each seat as its name badge (Trevor: player names are badges). -->
		<ul class="no-character" data-testid="no-character">
			{#each flow.noCharacter as seatId (seatId)}
				<li><SeatBadge {game} {seatId} /></li>
			{/each}
		</ul>
	{/if}
	{#if flow.unseen.length > 0}
		<p class="ask-note">{t('day.startNotLooked')}</p>
		<ul class="not-looked" data-testid="not-looked">
			{#each looking as seatId (seatId)}
				<li><PlayerBadge name={seatName(game, seatId)} /></li>
			{:else}<NoneState as="li" inline />{/each}
		</ul>
	{/if}
	{#if flow.setupLeft.length > 0}
		<p class="ask-note">Setup reminders not yet placed:</p>
		<!-- The tokens themselves, as on the board (Trevor, 2026-10-30). -->
		<ReminderTokenRow testid="setup-left">
			{#each flow.setupLeft as { key, suggestion } (key)}
				<li>
					<BoardReminder
						label={suggestion.label}
						character={characters.get(suggestion.characterId)}
						alignment={placingAlignment(game, suggestion.characterId, characters)}
					/>
				</li>
			{/each}
		</ReminderTokenRow>
	{/if}
	<!-- A setup change not yet made (M22): the Bounty Hunter with no evil Townsfolk. The first
	     night's Starting alignment step offers the choice too. -->
	{#if flow.alignmentsLeft.length > 0}
		<p class="ask-note">Starting alignment not yet chosen:</p>
		<ul class="alignments-left" data-testid="alignments-left">
			{#each flow.alignmentsLeft as task (`${task.characterId}:${task.type}:${task.alignment}`)}
				<li>
					<CharacterPiece
						template="badge"
						characterId={task.characterId}
						character={characters.get(task.characterId)}
					/>: {task.summary}
				</li>
			{/each}
		</ul>
	{/if}
</ConfirmDialog>

<ConfirmDialog
	bind:open={flow.endNightOpen}
	title="End the night?"
	boardInView
	onConfirm={() => flow.endNight()}
>
	<!-- Whether the day opens after it is only in Settings (Trevor, 2026-10-30). -->
	{#snippet headActions()}<AidMenu aid="dayAfterNight" />{/snippet}
</ConfirmDialog>

<!-- A game with no nights and no day vote: the round ends and the next begins. -->
<ConfirmDialog
	bind:open={flow.endRoundOpen}
	title={t('day.endRoundConfirm', { round: dayLabel(game.pastDays.length) })}
	boardInView
	onConfirm={() => flow.endDay()}
/>

<!-- The same question as the day view's Execution. -->
<ExecutionDialog
	bind:open={flow.endDayOpen}
	{game}
	{characters}
	chosen={flow.executeChosen}
	saveChosen={flow.executeSave}
	{notStarted}
	onConfirm={(...args) => flow.executeAndEndDay(...args)}
	onPlay={(...args) => flow.playChoice(...args)}
/>

<style>
	.ask-note {
		margin: 0;
	}
	.alignments-left {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.no-character,
	.not-looked {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* What is asked next stands apart from the names. */
	.not-looked {
		margin-bottom: var(--space-2);
	}
</style>
