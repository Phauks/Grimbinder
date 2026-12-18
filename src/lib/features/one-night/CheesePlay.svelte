<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		cheeseAct,
		cheeseSeatView,
		cheeseTableView,
		type CheeseAction
	} from '#lib/core/one-night/cheese-party.ts';
	import { nextTurn, type CheeseGame } from '#lib/core/one-night/cheese-thief.ts';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import CheeseEnd from './CheeseEnd.svelte';
	import CheeseTurn from './CheeseTurn.svelte';
	import DayClock from './DayClock.svelte';
	import TurnGate from './TurnGate.svelte';
	import VoteChips from './VoteChips.svelte';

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
	const seat = $derived(nextTurn(game));
	const table = $derived(cheeseTableView(game, Date.now()));

	function act(by: number | 'host', action: CheeseAction) {
		const next = cheeseAct(game, by, action, Date.now());
		if (typeof next !== 'string') cheeseThief.set(next);
	}

	const lastOfRound = $derived(game.done.filter((d) => !d).length === 1);
	const doneLabel = $derived(
		!lastOfRound
			? t('one-night.done')
			: game.phase === 'night'
				? t('one-night.doneNight')
				: t('one-night.doneLearn')
	);
</script>

<WordGameScreen
	testid="cheese-thief"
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
			name={game.players[seat]}
			turn="{game.phase}:{seat}"
			showLabel={game.phase === 'night' ? t('one-night.showMine') : t('one-night.showSeen')}
		>
			<CheeseTurn
				view={cheeseSeatView(game, seat)}
				players={game.players}
				act={(action) => act(seat, action)}
				{doneLabel}
			/>
		</TurnGate>
	{:else if game.phase === 'day'}
		{#if game.clock}
			<DayClock clock={game.clock} onrun={(run) => act('host', { type: 'clock', run })} />
		{/if}
		<p class="lead">{t('one-night.talk')}</p>
		<VoteChips
			players={game.players}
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
</WordGameScreen>
