<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import { resolve } from '$app/paths';
	import {
		diceAct,
		diceSeatView,
		diceTableView,
		type DiceAction
	} from '#lib/core/one-night/dice-party.ts';
	import type { DiceGame } from '#lib/core/one-night/dice.ts';
	import { nextTurn } from '#lib/core/one-night/night.ts';
	import { diceOf, roleOf } from '#lib/core/one-night/rules.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { diceNight } from './night-games.svelte.ts';
	import DiceEnd from './DiceEnd.svelte';
	import DiceTurn from './DiceTurn.svelte';
	import DiceResult from './DiceResult.svelte';
	import MostVotesTurn from './MostVotesTurn.svelte';
	import NightTable from './NightTable.svelte';
	import TakeTurn from './TakeTurn.svelte';
	import { passedDoneLabel, phaseLine } from './table-words.ts';
	import TurnGate from './TurnGate.svelte';

	/**
	 * The Pie Thief on one phone passed round (Trevor, 2026-12-18). In the first round each player
	 * sees their role and die and makes their choice; in the second each sees who was awake with
	 * them and what they learned. Then the day: talk, everyone points at once, and the phone
	 * records who got the most votes. Each turn is the same screen a player's own device shows
	 * (DiceTurn), and the same moves.
	 */
	interface Props {
		game: DiceGame;
	}

	let { game }: Props = $props();
	const rules = $derived(game.rules);
	const store = $derived(diceNight(game.game));
	/** Whose turn it is in the night. */
	const seat = $derived(
		game.phase === 'night' || game.phase === 'learn' ? nextTurn(game) : undefined
	);
	const table = $derived(diceTableView(game, Date.now()));

	function act(by: number | 'host', action: DiceAction) {
		const next = diceAct(game, by, action, Date.now());
		if (typeof next !== 'string') store.set(next);
	}

	const doneLabel = $derived(passedDoneLabel(game));
	const picks = new SeatPicks();
</script>

<NightTable
	testid={rules.id}
	name={rules.name}
	features={tableFeatures(rules)}
	status={phaseLine(game.phase, { seat, count: game.players.length })}
	phase={game.phase}
	players={game.players}
	{picks}
	acting={seat ?? table.taker?.seat}
	clock={game.clock}
	onrun={(run) => act('host', { type: 'clock', run })}
>
	{#snippet middle()}
		{#if table.end}<DiceResult {rules} end={table.end} players={game.players} />{/if}
	{/snippet}
	{#snippet turn()}
		{#if seat !== undefined}
			<TurnGate
				name={game.players[seat]}
				turn="{game.phase}:{seat}"
				showLabel={game.phase === 'night' ? t('one-night.showMine') : t('one-night.showSeen')}
			>
				<DiceTurn
					{rules}
					view={diceSeatView(game, seat)}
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
				question={t('one-night.takerVote', { taker: roleOf(rules, diceOf(rules).taker).one })}
				noOne={rules.vote.least > 1 ? rules.vote.least : undefined}
				submitLabel={t('one-night.showCards')}
				onvote={(seats) => act('host', { type: 'most', seats })}
			/>
		{:else if table.taker}
			<TakeTurn
				{rules}
				players={game.players}
				taker={table.taker}
				targets={diceSeatView(game, table.taker.seat).take}
				{picks}
				passed
				ontake={(target) => act(table.taker!.seat, { type: 'take', seat: target })}
			/>
		{:else if table.end}
			<DiceEnd {rules} end={table.end} players={game.players} />
			<div class="actions two">
				<Button icon="add" href={resolve('/new-game')}>{t('one-night.newGame')}</Button>
				<Button variant="accent" onclick={() => store.again()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{/snippet}
</NightTable>
