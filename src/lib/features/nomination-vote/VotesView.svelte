<script lang="ts">
	import type { Command } from '#lib/core/engine/index.ts';
	import { nominationLog, type LoggedNomination } from '#lib/core/rules/day/nomination-log.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { loggedOn } from '#lib/features/reference/game-words.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NominationLog from './NominationLog.svelte';
	import { setOpenVote, withOpenVotes } from './slow-count.svelte.ts';
	import StartDialog from '#lib/features/secret-choice/StartDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import VotesDialog from './VotesDialog.svelte';

	/**
	 * The pane's Votes (Trevor, 2026-12-22, picked "B: Its own view, Votes"): every day of the
	 * game, the newest first and all open, each with its nominations. Today's are tapped to set
	 * their votes by hand; an earlier day is only read, as its votes are spent. Above them, a
	 * secret choice to start, which any part of a game may ask for (plan M247).
	 */
	interface Props {
		game: OpenGame;
		/** Left out where nothing may change: a spectator's pane, an ended game. */
		run?: (command: Command) => boolean;
	}
	let { game, run }: Props = $props();

	const days = $derived(
		[...game.game.pastDays, withOpenVotes(game.game, game.characters)]
			.map((log, number) => ({ log, number, count: nominationLog(log).length }))
			// Before the first day there is nothing to nominate in.
			.filter(({ number, count }) => number > 0 || count > 0)
			.reverse()
	);
	const today = $derived(game.game.pastDays.length);

	let editing = $state.raw<LoggedNomination>();
	let open = $state(false);
	let choosing = $state(false);
	/** An open vote's hands are the room's to keep, not the log's yet. */
	const setVotes = (command: Command): boolean =>
		(command.type === 'RecordVotes' &&
			setOpenVote(game.game, command.entryId, command.voters ?? [])) ||
		!!run?.(command);
	function edit(nomination: LoggedNomination) {
		editing = nomination;
		open = true;
	}
</script>

{#snippet secretChoice()}
	{#if run}<Button data-secret-choice onclick={() => (choosing = true)}
			>{t('secret-choice.title')}</Button
		>{/if}
{/snippet}

{#if run}<StartDialog bind:open={choosing} game={game.game} />{/if}
{#if days.length}{@render secretChoice()}{/if}
{#each days as { log, number, count } (number)}
	<Collapsible title={loggedOn(number)} {count}>
		<NominationLog
			game={game.game}
			characters={game.characters}
			day={log}
			onEdit={run && number === today ? edit : undefined}
		/>
	</Collapsible>
{:else}
	<div class="empty">
		<NoneState icon="vote" text={t('none.votes')} fill />
		{@render secretChoice()}
	</div>
{/each}

{#if editing && run}
	<VotesDialog
		bind:open
		nomination={editing}
		game={game.game}
		characters={game.characters}
		run={setVotes}
	/>
{/if}

<style>
	/* The button keeps its place at the top, and "No votes" the middle of the whole room. */
	.empty {
		display: grid;
		flex: 1;
		min-height: 100%;
	}
	.empty > :global(*) {
		grid-area: 1 / 1;
	}
	.empty > :global([data-secret-choice]) {
		place-self: start;
	}
</style>
