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
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import { werewords } from './werewords-game.svelte.ts';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import TableClock from './TableClock.svelte';
	import WerewordsSetup from './WerewordsSetup.svelte';

	/**
	 * Werewords on one phone: passed round the table, each player holds to see their secret
	 * role, the Mayor, the Seer and the werewolves the word too; then the Mayor keeps the phone as
	 * the answer board, on the day clock, and it records who the werewolves or the table name, a tap on a seat
	 * round the table (TableGameScreen).
	 */
	const game = $derived(werewords.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	const names = (seats: readonly number[]) => seats.map(name).join(t('word-games.and'));

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	/** The seat tapped: who the werewolves name, or the table points at. */
	let chosen = $state<number | null>();
	const tappable = $derived(round?.phase === 'seer' || round?.phase === 'werewolf');

	function marksOf(seat: number): SeatMark[] {
		if (!round) return [];
		const done = round.phase === 'done';
		return [
			...(seat === round.mayor && !done && round.phase !== 'deal'
				? [{ text: t('word-games.mayor') }]
				: []),
			...(round.phase === 'deal' && seat < round.dealt
				? [{ text: t('word-games.mark.seen'), kind: 'done' as const }]
				: []),
			...(done && seat === round.seer
				? [{ text: t('word-games.role.seer'), kind: 'now' as const }]
				: []),
			...(done && round.werewolves.includes(seat)
				? [{ text: t('word-games.role.werewolf'), kind: 'now' as const }]
				: [])
		];
	}
	const seats = $derived.by<RingSeat[]>(() => {
		if (!game || !round) return [];
		return game.players.map((player, seat) => ({
			name: player,
			marks: marksOf(seat),
			acting: seat === seeing,
			picked: tappable ? seat === chosen : undefined,
			disabled: round.phase === 'seer' && !canName(game).includes(seat)
		}));
	});
	function choose(seat: number | null, next: typeof namedSeer) {
		if (game && seat !== null) werewords.set(next(game, seat));
		chosen = undefined;
	}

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
	<Page title={t('word-games.werewords')} gameMenu><WerewordsSetup /></Page>
{:else}
	<TableGameScreen
		testid="werewords"
		name={t('word-games.werewords')}
		status={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.mayorIs', { name: name(round.mayor) })
		].join(' · ')}
		phase={round.phase}
		{seats}
		onseat={tappable ? (seat) => (chosen = seat) : undefined}
	>
		{#snippet centre()}
			{#if round.phase === 'deal' && seeing !== undefined && card}
				<SecretCard label={t('word-games.holdToSee', { name: name(seeing) })}>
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
				</SecretCard>
			{:else if round.phase === 'ask'}
				<TableClock
					clock={round.clock}
					ontimeup={() => werewords.set(timeUp(game))}
					onrun={(run) =>
						werewords.set(run ? startClock(game, Date.now()) : stopClock(game, Date.now()))}
					testid="werewords-clock"
				/>
			{:else if round.phase === 'seer' && round.hunt}
				<TableClock clock={round.hunt} ontimeup={() => {}} testid="werewords-hunt" />
			{:else if round.phase === 'werewolf'}
				<p class="who">
					{round.ranOut === 'answers' ? t('word-games.answersOut') : t('word-games.timeUp')}
				</p>
			{:else if round.phase === 'done' && round.outcome && round.named !== undefined}
				<p class="who" data-testid="werewords-outcome">
					{t(`word-games.werewordsOutcome.${round.outcome}`, { name: name(round.named) })}
				</p>
			{/if}
		{/snippet}

		{#snippet turn()}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					lastLabel={t('word-games.seenQuestions')}
					onseen={() => werewords.set(seen(game))}
				/>
			{:else if round.phase === 'ask'}
				<p class="lead">{t('word-games.askTheMayor', { name: name(round.mayor) })}</p>
				<p class="lead">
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
					<!-- One of the answers, not a bar over them: on a short phone they scroll together. -->
					<div class="correct">
						<Button variant="accent" onclick={() => werewords.set(correct(game, Date.now()))}
							>{t('word-games.answer.correct')}</Button
						>
					</div>
				</div>
			{:else if round.phase === 'seer'}
				<p class="lead">{t('word-games.wordFound', { word: round.word })}</p>
				<SeatVoteTurn
					bind:vote={chosen}
					question={t('word-games.whoIsSeer')}
					noOne={false}
					revealLabel={t('word-games.reveal.place')}
					onvote={(seat) => choose(seat, namedSeer)}
				/>
			{:else if round.phase === 'werewolf'}
				<SeatVoteTurn
					bind:vote={chosen}
					question={t('word-games.pointAtWerewolf')}
					noOne={false}
					revealLabel={t('word-games.reveal.place')}
					onvote={(seat) => choose(seat, pointedAt)}
				/>
			{:else if round.phase === 'done'}
				<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={() => werewords.set(nextRound(game))}
						>{t('word-games.nextRound')}</Button
					>
				</div>
			{/if}
		{/snippet}
	</TableGameScreen>
{/if}

<style>
	.board {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
		gap: var(--space-2);
	}
	.correct {
		display: grid;
		grid-column: 1 / -1;
	}
</style>
