<script lang="ts">
	import { resolve } from '$app/paths';
	import { askTableView, freshAsk } from '#lib/core/word-games/ask-party.ts';
	import type { AskRules } from '#lib/core/word-games/ask-rules.ts';
	import {
		answered,
		askCard,
		askTimeUp,
		finderCounts,
		finderJudged,
		foundWord,
		looked,
		nameSeat,
		nextAsk,
		nextToLook,
		runClock,
		type AskGame
	} from '#lib/core/word-games/ask.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import AnswerBoard from './AnswerBoard.svelte';
	import type { AskStore } from './ask-games.svelte.ts';
	import { calledRole, namedBy, sought } from './ask-text.ts';
	import AskCard from './AskCard.svelte';
	import AskTable from './AskTable.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * A secret word game of questions on one phone passed round the table: each player holds to
	 * see their card; then the phone lies in the middle, or with the one who answers, with the
	 * clock and any counted answers, and records who found the word and whom the table names,
	 * each a tap on a seat round the table.
	 */
	interface Props {
		rules: AskRules;
		store: AskStore;
	}

	let { rules, store }: Props = $props();
	const game = $derived(store.game);
	const round = $derived(game?.round);
	const table = $derived(game && askTableView(freshAsk(game), Date.now()));
	const name = (seat: number) => game?.players[seat] ?? '';
	/** The seat tapped: who found the word, then who is named. */
	let chosen = $state<number | null>();

	const seeing = $derived(game ? nextToLook(game) : undefined);
	const secret = $derived(game && seeing !== undefined ? askCard(game, seeing) : undefined);
	const acting = $derived(seeing ?? (round?.phase === 'finder' ? round.finder : undefined));

	function set(next: AskGame) {
		chosen = undefined;
		store.set(next);
	}
</script>

{#if game && round && table}
	{@const byRole = table.search?.by !== undefined}
	<AskTable
		{rules}
		{table}
		clock={round.clock}
		talk={round.phase === 'name' ? round.talk : undefined}
		acting={acting === undefined ? [] : [acting]}
		onseat={round.phase === 'name' || (round.phase === 'ask' && finderCounts(game))
			? (seat) => (chosen = seat)
			: undefined}
		picked={chosen}
		ontimeup={() => set(askTimeUp(game, Date.now()))}
		onrun={(run) => store.set(runClock(game, run, Date.now()))}
	>
		{#snippet card()}
			{#if seeing !== undefined && secret}
				<SecretCard name={name(seeing)}>
					<AskCard {rules} card={secret} players={game.players} />
				</SecretCard>
			{/if}
		{/snippet}

		{#snippet turn()}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					lastLabel={t('word-games.seenQuestions')}
					onseen={() => store.set(looked(game))}
				/>
			{:else if round.phase === 'ask'}
				<p class="lead">
					{round.answers
						? t('word-games.askCounted', { name: name(round.answerer) })
						: t('word-games.askAnswerer', { name: name(round.answerer) })}
				</p>
				<AnswerBoard
					left={round.answers}
					onanswer={(answer) => store.set(answered(game, answer, Date.now()))}
					oncorrect={finderCounts(game) ? undefined : () => set(foundWord(game, Date.now()))}
					testid={rules.id}
				/>
				{#if finderCounts(game)}
					<SeatVoteTurn
						bind:vote={chosen}
						question={t('word-games.whoFound')}
						noOne={false}
						revealLabel={t('word-games.foundIt')}
						onvote={(seat) => seat !== null && set(foundWord(game, Date.now(), seat))}
					/>
				{/if}
			{:else if round.phase === 'finder' && round.finder !== undefined}
				<p class="lead">
					{t('word-games.isFinder', {
						name: name(round.finder),
						role: calledRole(rules, rules.ending.found.seek)
					})}
				</p>
				<YesNoTurn
					question={t('word-games.mostSayYes')}
					onvote={(yes) => set(finderJudged(game, yes))}
				/>
			{:else if round.phase === 'name'}
				{#if byRole && table.word}
					<p class="lead">
						{t('word-games.showYourselves', {
							word: table.word,
							many: namedBy(rules, table),
							role: sought(rules, table)
						})}
					</p>
				{:else if round.finder !== undefined}
					<p class="lead">{t('word-games.tieBreak', { name: name(round.finder) })}</p>
				{/if}
				<SeatVoteTurn
					bind:vote={chosen}
					question={byRole
						? t('word-games.whomTheyName', {
								many: namedBy(rules, table),
								role: sought(rules, table)
							})
						: t('word-games.pointAt', { role: sought(rules, table) })}
					noOne={false}
					revealLabel={t('word-games.reveal.place')}
					onvote={(seat) => seat !== null && set(nameSeat(game, seat))}
				/>
			{:else if round.phase === 'done'}
				<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new-game')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={() => set(nextAsk(game))}
						>{t('word-games.nextRound')}</Button
					>
				</div>
			{/if}
		{/snippet}
	</AskTable>
{/if}
