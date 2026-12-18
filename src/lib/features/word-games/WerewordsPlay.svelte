<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		answered,
		canAnswer,
		canName,
		cardOf,
		correct,
		namedSeer,
		nextRound,
		nextToSee,
		pointedAt,
		seen,
		startClock,
		stopClock,
		timeUp,
		type Answer
	} from '#lib/core/word-games/werewords.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { werewords } from './werewords-game.svelte.ts';
	import PassThePhone from './PassThePhone.svelte';
	import TableVote from './TableVote.svelte';
	import WordClock from './WordClock.svelte';
	import WordGameScreen from './WordGameScreen.svelte';

	/**
	 * Werewords on one phone: passed round the table, each player holds to see their secret
	 * role, the Mayor, the Seer and the werewolves the word too; then the Mayor keeps the phone as
	 * the answer board, on the day clock, and it records who the werewolves or the table name.
	 */
	const game = $derived(werewords.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	const names = (seats: readonly number[]) => seats.map(name).join(t('word-games.and'));

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const running = $derived(round?.clock.since !== undefined);

	const ANSWERS: Answer[] = ['yes', 'no', 'maybe', 'soClose'];
	/** How many of an answer are left, shown beside it; Yes and No show the shared pile above. */
	const leftOf = (answer: Answer): number | undefined =>
		answer === 'maybe'
			? round?.answers.maybe
			: answer === 'soClose'
				? round?.answers.soClose
				: undefined;
</script>

{#if !game || !round}
	<NoneState text={t('word-games.noGame', { game: t('word-games.werewords') })} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<WordGameScreen
		testid="werewords"
		phase={round.phase}
		pills={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.mayorIs', { name: name(round.mayor) })
		]}
	>
		{#if round.phase === 'deal' && seeing !== undefined && card}
			<PassThePhone
				name={name(seeing)}
				last={seeing === game.players.length - 1}
				lastLabel={t('word-games.seenQuestions')}
				onseen={() => werewords.set(seen(game))}
			>
				{#if card.mayor}
					<span class="kind">{t('word-games.youAre')}</span>
					<strong>{t('word-games.mayor')}</strong>
					<span class="kind">{t('word-games.secretRole')}</span>
				{:else}
					<span class="kind">{t('word-games.youAre')}</span>
				{/if}
				<strong>{t(`word-games.role.${card.role}`)}</strong>
				{#if card.word}<span class="kind">{t('word-games.theWord')}</span><strong
						>{card.word}</strong
					>{/if}
				{#if card.pack}<span class="kind">{t('word-games.otherWerewolf')}</span><strong
						>{names(card.pack)}</strong
					>{/if}
			</PassThePhone>
		{:else if round.phase === 'ask'}
			<WordClock
				clock={round.clock}
				ontimeup={() => werewords.set(timeUp(game))}
				testid="werewords-clock"
			/>
			<div class="clock-row">
				{#if running}
					<Button onclick={() => werewords.set(stopClock(game, Date.now()))}
						>{t('word-games.pauseClock')}</Button
					>
				{:else}
					<Button variant="accent" onclick={() => werewords.set(startClock(game, Date.now()))}
						>{t('word-games.startClock')}</Button
					>
				{/if}
			</div>
			<p class="lead">{t('word-games.askTheMayor', { name: name(round.mayor) })}</p>
			<p class="who">
				{t('word-games.yesNoLeft')}
				<CountBadge count={round.answers.yesNo} testid="werewords-yes-no" />
			</p>
			<div class="board" data-testid="werewords-board">
				{#each ANSWERS as answer (answer)}
					<Button
						disabled={!canAnswer(game, answer)}
						onclick={() => werewords.set(answered(game, answer, Date.now()))}
						>{t(`word-games.answer.${answer}`)}
						{#if leftOf(answer) !== undefined}<CountBadge
								count={leftOf(answer) ?? 0}
							/>{/if}</Button
					>
				{/each}
			</div>
			<div class="actions">
				<Button variant="accent" onclick={() => werewords.set(correct(game, Date.now()))}
					>{t('word-games.answer.correct')}</Button
				>
			</div>
		{:else if round.phase === 'seer' && round.hunt}
			<WordClock clock={round.hunt} ontimeup={() => {}} testid="werewords-hunt" />
			<p class="lead">{t('word-games.wordFound', { word: round.word })}</p>
			<TableVote
				players={canName(game).map((seat) => ({ seat, name: name(seat) }))}
				question={t('word-games.whoIsSeer')}
				noOne={false}
				revealLabel={t('word-games.reveal.place')}
				onvote={(seat) => seat !== null && werewords.set(namedSeer(game, seat))}
			/>
		{:else if round.phase === 'werewolf'}
			<p class="who">
				{round.ranOut === 'answers' ? t('word-games.answersOut') : t('word-games.timeUp')}
			</p>
			<TableVote
				players={game.players.map((player, seat) => ({ seat, name: player }))}
				question={t('word-games.pointAtWerewolf')}
				noOne={false}
				revealLabel={t('word-games.reveal.place')}
				onvote={(seat) => seat !== null && werewords.set(pointedAt(game, seat))}
			/>
		{:else if round.phase === 'done' && round.outcome && round.named !== undefined}
			<p class="who" data-testid="werewords-outcome">
				{t(`word-games.werewordsOutcome.${round.outcome}`, { name: name(round.named) })}
			</p>
			<p class="lead">
				{t('word-games.seerAndWerewolves', {
					seer: name(round.seer),
					werewolves: names(round.werewolves)
				})}
			</p>
			<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
				<Button variant="accent" onclick={() => werewords.set(nextRound(game))}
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
	.board {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
</style>
