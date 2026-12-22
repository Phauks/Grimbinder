<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshWerewords, werewordsTableView } from '#lib/core/word-games/werewords-party.ts';
	import {
		answered,
		cardOf,
		correct,
		namedSeer,
		nextRound,
		nextToSee,
		pointedAt,
		seen,
		startClock,
		stopClock,
		timeUp
	} from '#lib/core/word-games/werewords.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import { werewords } from './werewords-game.svelte.ts';
	import WerewordsBoard from './WerewordsBoard.svelte';
	import WerewordsCard from './WerewordsCard.svelte';
	import WerewordsTable from './WerewordsTable.svelte';

	/**
	 * Werewords on one phone: passed round the table, each player holds to see their secret
	 * role, the Mayor, the Seer and the werewolves the word too; then the Mayor keeps the phone as
	 * the answer board, on the day clock, and it records who the werewolves or the table name, a
	 * tap on a seat round the table.
	 */
	const game = $derived(werewords.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const secret = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	/** The seat tapped: who the werewolves name, or the table points at. */
	let chosen = $state<number | null>();
	function choose(seat: number | null, next: typeof namedSeer) {
		if (game && seat !== null) werewords.set(next(game, seat));
		chosen = undefined;
	}
</script>

{#if game && round}
	<WerewordsTable
		table={werewordsTableView(freshWerewords(game), Date.now())}
		clock={round.clock}
		hunt={round.hunt}
		acting={seeing === undefined ? [] : [seeing]}
		onseat={round.phase === 'seer' || round.phase === 'werewolf'
			? (seat) => (chosen = seat)
			: undefined}
		picked={chosen}
		ontimeup={() => werewords.set(timeUp(game))}
		onrun={(run) => werewords.set(run ? startClock(game, Date.now()) : stopClock(game, Date.now()))}
	>
		{#snippet card()}
			{#if seeing !== undefined && secret}
				<SecretCard name={name(seeing)}>
					<WerewordsCard card={secret} players={game.players} />
				</SecretCard>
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
				<WerewordsBoard
					left={round.answers}
					onanswer={(answer) => werewords.set(answered(game, answer, Date.now()))}
					oncorrect={() => werewords.set(correct(game, Date.now()))}
				/>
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
	</WerewordsTable>
{/if}
