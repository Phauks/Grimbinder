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
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import { insider } from './insider-game.svelte.ts';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import TableClock from './TableClock.svelte';
	import InsiderSetup from './InsiderSetup.svelte';

	/**
	 * Insider on one phone passed round the table: each player holds to see their role, the
	 * Master and the Insider the word too; then the phone lies in the middle with the clock while
	 * the table questions the Master, and records who found the word and the two votes, each a tap on a seat round the table
	 * (TableGameScreen).
	 */
	const game = $derived(insider.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	/** The seat tapped: who found the word, then who the table points at. */
	let chosen = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const asking = $derived(round?.phase === 'ask');
	const tappable = $derived(asking || round?.phase === 'point');

	function marksOf(seat: number): SeatMark[] {
		if (!round) return [];
		return [
			...(seat === round.master && round.phase !== 'deal'
				? [{ text: t('word-games.role.master') }]
				: []),
			...(round.phase === 'deal' && seat < round.dealt
				? [{ text: t('word-games.mark.seen'), kind: 'done' as const }]
				: []),
			...(seat === round.guesser ? [{ text: t('word-games.foundIt'), kind: 'done' as const }] : []),
			...(round.phase === 'done' && seat === round.insider
				? [{ text: t('word-games.role.insider'), kind: 'now' as const }]
				: [])
		];
	}
	const seats = $derived.by<RingSeat[]>(() => {
		if (!game || !round) return [];
		const offered = asking ? canGuess(game) : canPoint(game);
		return game.players.map((player, seat) => ({
			name: player,
			marks: marksOf(seat),
			acting: seat === (seeing ?? (round.phase === 'guesser' ? round.guesser : undefined)),
			picked: tappable ? seat === chosen : undefined,
			disabled: tappable && !offered.includes(seat)
		}));
	});

	function set(next: typeof game) {
		chosen = undefined;
		insider.set(next);
	}
</script>

{#if !game || !round}
	<Page title={t('word-games.insider')} gameMenu><InsiderSetup /></Page>
{:else}
	<TableGameScreen
		testid="insider"
		name={t('word-games.insider')}
		status={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.masterIs', { name: name(round.master) })
		].join(' · ')}
		phase={round.phase}
		{seats}
		onseat={tappable ? (seat) => (chosen = seat) : undefined}
	>
		{#snippet centre()}
			{#if round.phase === 'deal' && seeing !== undefined && card}
				<SecretCard label={t('word-games.holdToSee', { name: name(seeing) })}>
					<span class="kind">{t('word-games.youAre')}</span>
					<strong>{t(`word-games.role.${card.role}`)}</strong>
					{#if card.word}<span class="kind">{t('word-games.theWord')}</span><strong
							>{card.word}</strong
						>{/if}
				</SecretCard>
			{:else if round.phase === 'ask'}
				<TableClock
					clock={round.clock}
					ontimeup={() => set(timeUp(game))}
					onrun={(run) =>
						insider.set(run ? startClock(game, Date.now()) : stopClock(game, Date.now()))}
					testid="insider-clock"
				/>
			{:else if round.phase === 'done' && round.outcome}
				<p class="who" data-testid="insider-outcome">
					{t(`word-games.insiderOutcome.${round.outcome}`, {
						insider: name(round.insider),
						guesser: round.guesser === undefined ? '' : name(round.guesser),
						word: round.word
					})}
				</p>
			{/if}
		{/snippet}

		{#snippet turn()}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					lastLabel={t('word-games.seenQuestions')}
					onseen={() => insider.set(seen(game))}
				/>
			{:else if round.phase === 'ask'}
				<p class="lead">{t('word-games.askTheMaster', { name: name(round.master) })}</p>
				<SeatVoteTurn
					bind:vote={chosen}
					question={t('word-games.whoFound')}
					noOne={false}
					revealLabel={t('word-games.foundIt')}
					onvote={(seat) => seat !== null && set(found(game, seat, Date.now()))}
				/>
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
				<SeatVoteTurn
					bind:vote={chosen}
					question={t('word-games.pointAt')}
					noOne={false}
					revealLabel={t('word-games.reveal.place')}
					onvote={(seat) => seat !== null && set(pointed(game, seat))}
				/>
			{:else if round.phase === 'done'}
				<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={() => set(nextRound(game))}
						>{t('word-games.nextRound')}</Button
					>
				</div>
			{/if}
		{/snippet}
	</TableGameScreen>
{/if}
