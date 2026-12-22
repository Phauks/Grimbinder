<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshInsider, insiderTableView } from '#lib/core/word-games/insider-party.ts';
	import {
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
	import { insider } from './insider-game.svelte.ts';
	import InsiderTable from './InsiderTable.svelte';
	import PassTurn from './PassTurn.svelte';
	import RoleCard from './RoleCard.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * Insider on one phone passed round the table: each player holds to see their role, the
	 * Master and the Insider the word too; then the phone lies in the middle with the clock while
	 * the table questions the Master, and records who found the word and the two votes, each a tap
	 * on a seat round the table.
	 */
	const game = $derived(insider.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	/** The seat tapped: who found the word, then who the table points at. */
	let chosen = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const secret = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const acting = $derived(seeing ?? (round?.phase === 'guesser' ? round.guesser : undefined));

	function set(next: typeof game) {
		chosen = undefined;
		insider.set(next);
	}
</script>

{#if game && round}
	<InsiderTable
		table={insiderTableView(freshInsider(game), Date.now())}
		clock={round.clock}
		acting={acting === undefined ? [] : [acting]}
		onseat={round.phase === 'ask' || round.phase === 'point'
			? (seat) => (chosen = seat)
			: undefined}
		picked={chosen}
		ontimeup={() => set(timeUp(game))}
		onrun={(run) => insider.set(run ? startClock(game, Date.now()) : stopClock(game, Date.now()))}
	>
		{#snippet card()}
			{#if seeing !== undefined && secret}
				<SecretCard name={name(seeing)}>
					<RoleCard role={t(`word-games.role.${secret.role}`)} word={secret.word} />
				</SecretCard>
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
				<YesNoTurn
					question={t('word-games.mostSayYes')}
					onvote={(yes) => set(guesserVote(game, yes))}
				/>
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
	</InsiderTable>
{/if}
