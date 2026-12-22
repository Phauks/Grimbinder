<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		cheeseAct,
		cheeseSeatView,
		cheeseTableView,
		type CheeseAction
	} from '#lib/core/one-night/cheese-party.ts';
	import { nextTurn, type CheeseGame } from '#lib/core/one-night/cheese-thief.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import CheeseEnd from './CheeseEnd.svelte';
	import CheeseTurn from './CheeseTurn.svelte';
	import CheeseResult from './CheeseResult.svelte';
	import MostVotesTurn from './MostVotesTurn.svelte';
	import NightTable from './NightTable.svelte';
	import { passedDoneLabel, phaseLine } from './table-words.ts';
	import TurnGate from './TurnGate.svelte';

	/**
	 * Cheese Thief on one phone passed round (Trevor, 2026-12-18). In the first round each player
	 * sees their role and die and makes their choice; in the second each sees who was awake with
	 * them and what they learned. Then the day: talk, everyone points at once, and the phone
	 * records who got the most votes. Each turn is the same screen a player's own device shows
	 * (CheeseTurn), and the same moves.
	 */
	interface Props {
		game: CheeseGame;
	}

	let { game }: Props = $props();
	/** Whose turn it is in the night. */
	const seat = $derived(
		game.phase === 'night' || game.phase === 'learn' ? nextTurn(game) : undefined
	);
	const table = $derived(cheeseTableView(game, Date.now()));

	function act(by: number | 'host', action: CheeseAction) {
		const next = cheeseAct(game, by, action, Date.now());
		if (typeof next !== 'string') cheeseThief.set(next);
	}

	const doneLabel = $derived(passedDoneLabel(game));
	const picks = new SeatPicks();
</script>

<NightTable
	testid="cheese-thief"
	name={t('one-night.cheeseThief')}
	status={phaseLine(game.phase, { seat, count: game.players.length })}
	phase={game.phase}
	players={game.players}
	{picks}
	acting={seat}
	clock={game.clock}
	onrun={(run) => act('host', { type: 'clock', run })}
>
	{#snippet middle()}
		{#if table.end}<CheeseResult end={table.end} players={game.players} />{/if}
	{/snippet}
	{#snippet turn()}
		{#if seat !== undefined}
			<TurnGate
				name={game.players[seat]}
				turn="{game.phase}:{seat}"
				showLabel={game.phase === 'night' ? t('one-night.showMine') : t('one-night.showSeen')}
			>
				<CheeseTurn
					view={cheeseSeatView(game, seat)}
					players={game.players}
					{picks}
					act={(action) => act(seat, action)}
					{doneLabel}
				/>
			</TurnGate>
		{:else if game.phase === 'day'}
			<p class="lead">{t('one-night.talk')}</p>
			<MostVotesTurn
				{picks}
				count={game.players.length}
				question={t('one-night.cheeseVote')}
				submitLabel={t('one-night.showCards')}
				onvote={(seats) => act('host', { type: 'most', seats })}
			/>
		{:else if table.end}
			<CheeseEnd end={table.end} players={game.players} />
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('one-night.newGame')}</Button>
				<Button variant="accent" onclick={() => cheeseThief.again()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{/snippet}
</NightTable>
