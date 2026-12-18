<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		cardOf,
		clueGiven,
		clueTurn,
		mrWhiteGuessed,
		nextClueRound,
		nextRound,
		nextToSee,
		seen,
		stillIn,
		voted
	} from '#lib/core/word-games/undercover.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import ClueTurns from './ClueTurns.svelte';
	import PassThePhone from './PassThePhone.svelte';
	import TableVote from './TableVote.svelte';
	import { undercover } from './undercover-game.svelte.ts';
	import WordGameScreen from './WordGameScreen.svelte';

	/**
	 * Undercover on one phone passed round the table: each player holds to see their word (never
	 * told which word it is), the clues go round everyone still in, the table votes one player
	 * out and the phone shows their role, until the Civilians or the Undercover side has won.
	 * Mr. White, voted out, says a guess at the Civilians' word aloud before it is shown.
	 */
	const game = $derived(undercover.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	let wordShown = $state(false);

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const order = $derived(game ? stillIn(game) : []);
	const turn = $derived(game ? clueTurn(game) : undefined);
	const lastOut = $derived(round?.voted ?? undefined);

	/** Everyone round the table from the first clue giver, those out kept in place. */
	const turns = $derived.by(() => {
		if (!game || !round) return [];
		const count = game.players.length;
		return game.players.map((_, i) => {
			const seat = (round.first + i) % count;
			const at = order.indexOf(seat);
			return {
				name: name(seat),
				state: round.out.includes(seat)
					? ('out' as const)
					: at < round.clues
						? ('said' as const)
						: seat === turn
							? ('now' as const)
							: ('next' as const)
			};
		});
	});

	function guessed(right: boolean) {
		if (game) undercover.set(mrWhiteGuessed(game, right));
		wordShown = false;
	}
	function again() {
		if (!game) return;
		wordShown = false;
		undercover.set(nextRound(game));
	}
</script>

{#if !game || !round}
	<NoneState text={t('word-games.noGame', { game: t('word-games.undercover') })} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<WordGameScreen
		testid="undercover"
		phase={round.phase}
		pills={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.clueRound', { round: round.clueRound }),
			t('word-games.stillIn', { count: order.length })
		]}
	>
		{#if round.phase === 'deal' && seeing !== undefined && card}
			<PassThePhone
				name={name(seeing)}
				last={seeing === game.players.length - 1}
				onseen={() => undercover.set(seen(game))}
			>
				{#if card.word === undefined}
					<span class="kind">{t('word-games.youAre')}</span>
					<strong>{t('word-games.mrWhite')}</strong>
				{:else}
					<span class="kind">{t('word-games.yourWord')}</span>
					<strong>{card.word}</strong>
				{/if}
			</PassThePhone>
		{:else if round.phase === 'clues'}
			<p class="lead">{t('word-games.cluesIn')}</p>
			<ClueTurns {turns} />
			<div class="actions">
				<Button variant="accent" onclick={() => undercover.set(clueGiven(game))}
					>{round.clues === order.length - 1
						? t('word-games.toVoteOut')
						: t('word-games.nextPlayer')}</Button
				>
			</div>
		{:else if round.phase === 'vote'}
			{#key round.clueRound}
				<TableVote
					players={order.map((seat) => ({ seat, name: name(seat) }))}
					revealLabel={t('word-games.voteOut')}
					onvote={(seat) => undercover.set(voted(game, seat))}
				/>
			{/key}
		{:else if round.phase === 'guess' && lastOut !== undefined}
			<p class="who">{t('word-games.wasRole.mr-white', { name: name(lastOut) })}</p>
			<p class="lead">{t('word-games.mrWhiteGuess', { name: name(lastOut) })}</p>
			<!-- The word's line is kept in place, so nothing moves when it shows. -->
			<p class="word" data-testid="undercover-word">
				{wordShown ? t('word-games.theWordWas', { word: round.civilianWord }) : ''}
			</p>
			<div class="actions two">
				{#if wordShown}
					<Button onclick={() => guessed(false)}>{t('word-games.guessWrong')}</Button>
					<Button variant="accent" onclick={() => guessed(true)}
						>{t('word-games.guessRight')}</Button
					>
				{:else}
					<Button variant="accent" onclick={() => (wordShown = true)}
						>{t('word-games.showWord')}</Button
					>
				{/if}
			</div>
		{:else if round.phase === 'out'}
			<p class="who" data-testid="undercover-out">
				{lastOut === undefined
					? t('word-games.noOneOut')
					: t(`word-games.wasRole.${round.roles[lastOut]}`, { name: name(lastOut) })}
			</p>
			<ClueTurns {turns} />
			<div class="actions">
				<Button variant="accent" onclick={() => undercover.set(nextClueRound(game))}
					>{t('word-games.nextClueRound')}</Button
				>
			</div>
		{:else if round.phase === 'done' && round.winner}
			{#if lastOut !== undefined}
				<p class="lead">
					{t(`word-games.wasRole.${round.roles[lastOut]}`, { name: name(lastOut) })}
				</p>
			{/if}
			<p class="who" data-testid="undercover-winner">{t(`word-games.winner.${round.winner}`)}</p>
			<p class="lead">
				{t('word-games.words2', {
					civilian: round.civilianWord,
					undercover: round.undercoverWord
				})}
			</p>
			<ul class="roles" data-testid="undercover-roles">
				{#each game.players as player, seat (seat)}
					<li>
						{t(`word-games.wasRole.${round.roles[seat]}`, { name: player })}
					</li>
				{/each}
			</ul>
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
				<Button variant="accent" onclick={again}>{t('word-games.nextRound')}</Button>
			</div>
		{/if}
	</WordGameScreen>
{/if}

<style>
	.actions {
		display: grid;
	}
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
	.roles {
		margin: 0;
		padding-inline-start: 1.2rem;
		font-size: 1.1rem;
	}
</style>
