<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import { resolve } from '$app/paths';
	import {
		cardAct,
		cardSeatView,
		cardTableView,
		type CardAction
	} from '#lib/core/one-night/cards-party.ts';
	import type { CardGame } from '#lib/core/one-night/cards.ts';
	import { nextTurn } from '#lib/core/one-night/night.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CentreCards from './CentreCards.svelte';
	import MostVotesTurn from './MostVotesTurn.svelte';
	import NightTable from './NightTable.svelte';
	import { cardNight } from './night-games.svelte.ts';
	import OneNightEnd from './OneNightEnd.svelte';
	import OneNightResult from './OneNightResult.svelte';
	import OneNightTurn from './OneNightTurn.svelte';
	import TakeTurn from './TakeTurn.svelte';
	import { passedDoneLabel, phaseLine } from './table-words.ts';
	import TurnGate from './TurnGate.svelte';

	/**
	 * Before Sunup on one phone passed round (Trevor, 2026-12-18: "Both, one phone first"). The
	 * night is two rounds: in the first each player sees their card and makes their swap; the
	 * app makes every swap in wake order, and in the second round each sees what they learned and
	 * makes their look. Then the day: talk, everyone points at once, the phone records who got
	 * the most votes, and every card is shown. Each turn is the same screen a player's own device shows (OneNightTurn), and the same moves.
	 */
	interface Props {
		game: CardGame;
	}

	let { game }: Props = $props();
	const rules = $derived(game.rules);
	const store = $derived(cardNight(game.game));
	const name = (seat: number) => game.players[seat] ?? '';
	/** Whose turn it is in the night. */
	const seat = $derived(
		game.phase === 'night' || game.phase === 'learn' ? nextTurn(game) : undefined
	);
	const table = $derived(cardTableView(game, Date.now()));

	/** A move by `by`: the seat holding the phone, or the phone itself for the table. */
	function act(by: number | 'host', action: CardAction) {
		const next = cardAct(game, by, action, Date.now());
		if (typeof next !== 'string') store.set(next);
	}

	const doneLabel = $derived(passedDoneLabel(game));

	const picks = new SeatPicks();
	const cards = new SeatPicks();
	/** The Seer looks at a player or at the centre, so a tap on one undoes the other. */
	function pickSeat(at: number) {
		cards.chosen = [];
		picks.toggle(at);
	}
	function pickCard(at: number) {
		picks.chosen = [];
		cards.toggle(at);
	}
</script>

<NightTable
	testid={rules.id}
	name={rules.name}
	features={tableFeatures(rules)}
	status={phaseLine(game.phase, { seat, count: game.players.length })}
	phase={game.phase}
	players={game.players}
	{picks}
	onpick={pickSeat}
	acting={seat ?? table.taker?.seat}
	dead={table.end?.dead}
	clock={game.clock}
	onrun={(run) => act('host', { type: 'clock', run })}
>
	{#snippet middle()}
		{#if table.end}
			<OneNightResult {rules} end={table.end} players={game.players} />
		{:else if game.phase === 'night' || game.phase === 'learn'}
			<CentreCards places={table.centre} picks={cards} onpick={pickCard} />
		{/if}
	{/snippet}
	{#snippet turn()}
		{#if seat !== undefined}
			<TurnGate
				name={name(seat)}
				turn="{game.phase}:{seat}"
				showLabel={game.phase === 'night' ? t('one-night.showMine') : t('one-night.showSeen')}
			>
				{@render ownTurn(seat)}
			</TurnGate>
		{:else if game.phase === 'day'}
			<p class="lead">{t('one-night.talk')}</p>
			<MostVotesTurn
				{picks}
				count={game.players.length}
				question={t('one-night.mostVotes')}
				noOne={rules.vote.least > 1 ? rules.vote.least : undefined}
				submitLabel={t('one-night.showCards')}
				onvote={(seats) => act('host', { type: 'most', seats })}
			/>
		{:else if table.taker}
			<TakeTurn
				{rules}
				players={game.players}
				taker={table.taker}
				targets={cardSeatView(game, table.taker.seat).take}
				{picks}
				passed
				ontake={(target) => act(table.taker!.seat, { type: 'take', seat: target })}
			/>
		{:else if table.end}
			<OneNightEnd {rules} end={table.end} players={game.players} />
			<div class="actions two">
				<Button icon="add" href={resolve('/new-game')}>{t('one-night.newGame')}</Button>
				<Button variant="accent" onclick={() => store.again()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{/snippet}
</NightTable>

{#snippet ownTurn(by: number)}
	<OneNightTurn
		{rules}
		view={cardSeatView(game, by)}
		players={game.players}
		centre={table.centre}
		seats={picks}
		middle={cards}
		act={(action) => act(by, action)}
		{doneLabel}
		passed
	/>
{/snippet}
