<!--
	The questions the board asks before the game moves on (phase-flow.svelte.ts): Start game
	with setup reminders or a starting alignment left, End night, and the day's Execution.
-->
<script lang="ts">
	import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import ReminderTokenRow from '#lib/features/board/ReminderTokenRow.svelte';
	import ExecutionDialog from '#lib/features/day/ExecutionDialog.svelte';
	import type { PhaseFlow } from '#lib/features/grimoire/phase-flow.svelte.ts';
	import AidMenu from '#lib/features/settings/AidMenu.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import type { GamePhase, PlayedPhase } from '#lib/core/rules/game-phase.ts';
	import { phaseText } from '#lib/features/game/phase-text.ts';
	import ChangeList from '#lib/ui/primitives/ChangeList.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { dayLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import { placingAlignment } from './board.ts';

	interface Props {
		flow: PhaseFlow;
		game: Game;
		characters: CharacterLookup;
		/** The night or day in play. */
		now: GamePhase;
	}

	let { flow, game, characters, now }: Props = $props();

	/** Start game not yet tapped: the day's Execution warns (Trevor, 2026-11-01). */
	const notStarted = $derived(now.kind === 'setup');

	/** Put the board back as it was, when going back: on to start with. */
	let putBack = $state(true);
	/** Kept while the dialog closes, so its words and what Confirm does don't change. */
	let to = $state.raw<PlayedPhase>();
	const canPutBack = $derived(flow.goingEarlier && !!to && flow.phaseCursor(to) !== undefined);
	$effect(() => {
		if (!flow.goingTo) return;
		to = flow.goingTo;
		putBack = true;
	});
</script>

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

<!-- Another night or day, from the pane's drop-down (PhaseSelect). -->
<ConfirmDialog
	bind:open={() => flow.goingTo !== undefined, (open) => !open && (flow.goingTo = undefined)}
	title={t('day.goToPhase', { phase: to ? phaseText(to) : '' })}
	onConfirm={() => to && flow.goTo(to, canPutBack && putBack)}
>
	<ChangeList>
		<dt>{t('day.phaseNow')}</dt>
		<dd>{phaseText(now)}</dd>
		<dt>{t('day.phaseBecomes')}</dt>
		<dd>{to && phaseText(to)}</dd>
	</ChangeList>
	<Toggle
		label={t('day.putBoardBack')}
		checked={canPutBack && putBack}
		disabled={!canPutBack}
		onChange={(on) => (putBack = on)}
	/>
</ConfirmDialog>

<ConfirmDialog
	bind:open={flow.endNightOpen}
	title="End the night?"
	onConfirm={() => flow.endNight()}
>
	<!-- Whether the day opens after it is only in Settings (Trevor, 2026-10-30). -->
	{#snippet headActions()}<AidMenu aid="dayAfterNight" />{/snippet}
</ConfirmDialog>

<!-- A game with no nights and no day vote: the round ends and the next begins. -->
<ConfirmDialog
	bind:open={flow.endRoundOpen}
	title={t('day.endRoundConfirm', { round: dayLabel(game.pastDays.length) })}
	onConfirm={() => flow.endDay()}
/>

<!-- The same question as the day view's Execution. -->
<ExecutionDialog
	bind:open={flow.endDayOpen}
	{game}
	{characters}
	chosen={flow.executeChosen}
	{notStarted}
	onConfirm={(...args) => flow.executeAndEndDay(...args)}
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
	.no-character {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
