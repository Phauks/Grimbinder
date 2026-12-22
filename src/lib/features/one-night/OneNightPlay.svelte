<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		oneNightAct,
		oneNightSeatView,
		oneNightTableView,
		type OneNightAction
	} from '#lib/core/one-night/one-night-party.ts';
	import { nextTurn, type OneNightGame } from '#lib/core/one-night/one-night.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CentreCards from './CentreCards.svelte';
	import MostVotesTurn from './MostVotesTurn.svelte';
	import NightTable from './NightTable.svelte';
	import { oneNight } from './one-night-game.svelte.ts';
	import OneNightEnd from './OneNightEnd.svelte';
	import OneNightResult from './OneNightResult.svelte';
	import OneNightTurn from './OneNightTurn.svelte';
	import { passedDoneLabel, phaseLine } from './table-words.ts';
	import TurnGate from './TurnGate.svelte';

	/**
	 * One Night on one phone passed round (Trevor, 2026-12-18: "Both, one phone first"). The
	 * night is two rounds: in the first each player sees their card and makes their swap; the
	 * app makes every swap in wake order, and in the second round each sees what they learned and
	 * makes their look. Then the day: talk, everyone points at once, the phone records who got
	 * the most votes, a dead Hunter takes someone with them, and every card is shown. Each turn
	 * is the same screen a player's own device shows (OneNightTurn), and the same moves.
	 */
	interface Props {
		game: OneNightGame;
	}

	let { game }: Props = $props();
	const name = (seat: number) => game.players[seat] ?? '';
	/** Whose turn it is in the night. */
	const seat = $derived(
		game.phase === 'night' || game.phase === 'learn' ? nextTurn(game) : undefined
	);
	const table = $derived(oneNightTableView(game, Date.now()));

	/** A move by `by`: the seat holding the phone, or the phone itself for the table. */
	function act(by: number | 'host', action: OneNightAction) {
		const next = oneNightAct(game, by, action, Date.now());
		if (typeof next !== 'string') oneNight.set(next);
	}

	const doneLabel = $derived(passedDoneLabel(game));
	const hunter = $derived(game.phase === 'hunter' ? game.hunters?.[0] : undefined);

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
	testid="one-night"
	name={t('one-night.oneNight')}
	status={phaseLine(game.phase, { seat, count: game.players.length })}
	phase={game.phase}
	players={game.players}
	{picks}
	onpick={pickSeat}
	acting={seat ?? hunter}
	dead={table.end?.dead}
	clock={game.clock}
	onrun={(run) => act('host', { type: 'clock', run })}
>
	{#snippet middle()}
		{#if table.end}
			<OneNightResult end={table.end} players={game.players} />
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
				noOne
				submitLabel={t('one-night.showCards')}
				onvote={(seats) => act('host', { type: 'most', seats })}
			/>
		{:else if hunter !== undefined}
			{@render ownTurn(hunter)}
		{:else if table.end}
			<OneNightEnd end={table.end} players={game.players} />
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('one-night.newGame')}</Button>
				<Button variant="accent" onclick={() => oneNight.again()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{/snippet}
</NightTable>

{#snippet ownTurn(by: number)}
	<OneNightTurn
		view={oneNightSeatView(game, by)}
		players={game.players}
		centre={table.centre}
		seats={picks}
		middle={cards}
		act={(action) => act(by, action)}
		{doneLabel}
		passed
	/>
{/snippet}
