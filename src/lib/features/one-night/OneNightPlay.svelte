<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		oneNightAct,
		oneNightSeatView,
		oneNightTableView,
		type OneNightAction
	} from '#lib/core/one-night/one-night-party.ts';
	import { nextTurn, type OneNightGame } from '#lib/core/one-night/one-night.ts';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import DayClock from './DayClock.svelte';
	import { oneNight } from './one-night-game.svelte.ts';
	import OneNightEnd from './OneNightEnd.svelte';
	import OneNightTurn from './OneNightTurn.svelte';
	import TurnGate from './TurnGate.svelte';
	import VoteChips from './VoteChips.svelte';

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
	const seat = $derived(nextTurn(game));
	const table = $derived(oneNightTableView(game, Date.now()));

	/** A move by `by`: the seat holding the phone, or the phone itself for the table. */
	function act(by: number | 'host', action: OneNightAction) {
		const next = oneNightAct(game, by, action, Date.now());
		if (typeof next !== 'string') oneNight.set(next);
	}

	const lastOfRound = $derived(game.done.filter((d) => !d).length === 1);
	const doneLabel = $derived(
		!lastOfRound
			? t('one-night.done')
			: game.phase === 'night'
				? t('one-night.doneNight')
				: t('one-night.doneLearn')
	);
	const hunter = $derived(game.phase === 'hunter' ? game.hunters?.[0] : undefined);
</script>

<WordGameScreen
	testid="one-night"
	phase={game.phase}
	pills={game.phase === 'night'
		? [
				t('one-night.night'),
				t('one-night.turn', { turn: (seat ?? 0) + 1, count: game.players.length })
			]
		: game.phase === 'learn'
			? [
					t('one-night.secondRound'),
					t('one-night.turn', { turn: (seat ?? 0) + 1, count: game.players.length })
				]
			: game.phase === 'done'
				? [t('one-night.gameOver')]
				: [t('one-night.day')]}
>
	{#if (game.phase === 'night' || game.phase === 'learn') && seat !== undefined}
		<TurnGate
			name={name(seat)}
			turn="{game.phase}:{seat}"
			showLabel={game.phase === 'night' ? t('one-night.showMine') : t('one-night.showSeen')}
		>
			<OneNightTurn
				view={oneNightSeatView(game, seat)}
				players={game.players}
				centre={table.centre}
				act={(action) => act(seat, action)}
				{doneLabel}
				passed
			/>
		</TurnGate>
	{:else if game.phase === 'day'}
		{#if game.clock}
			<DayClock clock={game.clock} onrun={(run) => act('host', { type: 'clock', run })} />
		{/if}
		<p class="lead">{t('one-night.talk')}</p>
		<VoteChips
			players={game.players}
			question={t('one-night.mostVotes')}
			noOne
			submitLabel={t('one-night.showCards')}
			onvote={(seats) => act('host', { type: 'most', seats })}
		/>
	{:else if hunter !== undefined}
		<p class="who"><PlayerBadge name={name(hunter)} /></p>
		<OneNightTurn
			view={oneNightSeatView(game, hunter)}
			players={game.players}
			centre={table.centre}
			act={(action) => act(hunter, action)}
			{doneLabel}
			passed
		/>
	{:else if table.end}
		<OneNightEnd end={table.end} players={game.players} />
		<div class="actions two">
			<Button icon="add" href={resolve('/new')}>{t('one-night.newGame')}</Button>
			<Button variant="accent" onclick={() => oneNight.again()} data-testid="play-again"
				>{t('one-night.playAgain')}</Button
			>
		</div>
	{/if}
</WordGameScreen>
