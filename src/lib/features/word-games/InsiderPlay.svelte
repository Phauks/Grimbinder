<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		canGuess,
		canPoint,
		cardOf,
		found,
		guesserVote,
		nextRound,
		nextToSee,
		pointed,
		seen,
		startClock,
		stopClock,
		timeUp
	} from '#lib/core/word-games/insider.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { insider } from './insider-game.svelte.ts';
	import PassThePhone from './PassThePhone.svelte';
	import TableVote from './TableVote.svelte';
	import WordClock from './WordClock.svelte';
	import WordGameScreen from './WordGameScreen.svelte';

	/**
	 * Insider on one phone passed round the table: each player holds to see their role, the
	 * Master and the Insider the word too; then the phone lies in the middle with the clock while
	 * the table questions the Master, and records who found the word and the two votes.
	 */
	const game = $derived(insider.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	let finder = $state('');

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const running = $derived(round?.clock.since !== undefined);

	function set(next: typeof game) {
		finder = '';
		insider.set(next);
	}
</script>

{#if !game || !round}
	<NoneState text={t('word-games.noGame', { game: t('word-games.insider') })} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<WordGameScreen
		testid="insider"
		phase={round.phase}
		pills={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.masterIs', { name: name(round.master) })
		]}
	>
		{#if round.phase === 'deal' && seeing !== undefined && card}
			<PassThePhone
				name={name(seeing)}
				last={seeing === game.players.length - 1}
				lastLabel={t('word-games.seenQuestions')}
				onseen={() => insider.set(seen(game))}
			>
				<span class="kind">{t('word-games.youAre')}</span>
				<strong>{t(`word-games.role.${card.role}`)}</strong>
				{#if card.word}<span class="kind">{t('word-games.theWord')}</span><strong
						>{card.word}</strong
					>{/if}
			</PassThePhone>
		{:else if round.phase === 'ask'}
			<WordClock clock={round.clock} ontimeup={() => set(timeUp(game))} testid="insider-clock" />
			<div class="clock-row">
				{#if running}
					<Button onclick={() => insider.set(stopClock(game, Date.now()))}
						>{t('word-games.pauseClock')}</Button
					>
				{:else}
					<Button variant="accent" onclick={() => insider.set(startClock(game, Date.now()))}
						>{t('word-games.startClock')}</Button
					>
				{/if}
			</div>
			<p class="lead">{t('word-games.askTheMaster', { name: name(round.master) })}</p>
			<Select
				label={t('word-games.whoFound')}
				value={finder}
				options={canGuess(game).map((seat) => ({ value: String(seat), label: name(seat) }))}
				onChange={(v) => (finder = v)}
				testid="insider-finder"
			/>
			<div class="actions">
				<Button
					variant="accent"
					disabled={!finder}
					onclick={() => set(found(game, Number(finder), Date.now()))}
					>{t('word-games.foundIt')}</Button
				>
			</div>
		{:else if round.phase === 'guesser' && round.guesser !== undefined}
			<p class="lead">{t('word-games.isGuesserInsider', { name: name(round.guesser) })}</p>
			<p class="who">{t('word-games.mostSayYes')}</p>
			<div class="actions two">
				<Button onclick={() => set(guesserVote(game, false))}>{t('word-games.voteNo')}</Button>
				<Button variant="accent" onclick={() => set(guesserVote(game, true))}
					>{t('word-games.voteYes')}</Button
				>
			</div>
		{:else if round.phase === 'point' && round.guesser !== undefined}
			<p class="lead">{t('word-games.tieBreak', { name: name(round.guesser) })}</p>
			<TableVote
				players={canPoint(game).map((seat) => ({ seat, name: name(seat) }))}
				question={t('word-games.pointAt')}
				noOne={false}
				revealLabel={t('word-games.reveal.place')}
				onvote={(seat) => seat !== null && set(pointed(game, seat))}
			/>
		{:else if round.phase === 'done' && round.outcome}
			<p class="who" data-testid="insider-outcome">
				{t(`word-games.insiderOutcome.${round.outcome}`, {
					insider: name(round.insider),
					guesser: round.guesser === undefined ? '' : name(round.guesser),
					word: round.word
				})}
			</p>
			<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
				<Button variant="accent" onclick={() => set(nextRound(game))}
					>{t('word-games.nextRound')}</Button
				>
			</div>
		{/if}
	</WordGameScreen>
{/if}

<style>
	.actions,
	.clock-row {
		display: grid;
	}
</style>
