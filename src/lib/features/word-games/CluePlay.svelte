<script lang="ts">
	import { resolve } from '$app/paths';
	import { clueTableView, cluesWaitingOn, freshClues } from '#lib/core/word-games/clues-party.ts';
	import {
		cardOf,
		cardSeats,
		clueGiven,
		guessed,
		lineDrawn,
		nextClues,
		nextRound,
		nextToSee,
		seen,
		voted,
		wordWritten,
		type ClueGame
	} from '#lib/core/word-games/clues.ts';
	import { called, restOf, roleOf, type WordRules } from '#lib/core/word-games/rules.ts';
	import { sameWord } from '#lib/core/word-games/table.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { ClueStore } from './clue-games.svelte.ts';
	import { wanted } from './clue-text.ts';
	import ClueCard from './ClueCard.svelte';
	import ClueResult from './ClueResult.svelte';
	import ClueTable from './ClueTable.svelte';
	import DrawingPad from './DrawingPad.svelte';
	import GuessTurn from './GuessTurn.svelte';
	import MasterWrites from './MasterWrites.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';

	/**
	 * A secret word game on one phone passed round the table (Trevor, 2026-12-17: "Each phone,
	 * plus pass one round"): each player holds to see their own card, the clues go round in turn
	 * (said, or drawn on one shared drawing), the table votes aloud and the phone records it.
	 * With one vote, whoever is caught guesses the word aloud before it is shown. Where votes go
	 * on, the guess is typed and the phone judges it, so a wrong one never shows the word to a
	 * table still playing.
	 */
	interface Props {
		rules: WordRules;
		store: ClueStore;
	}

	let { rules, store }: Props = $props();
	const game = $derived(store.game);
	const round = $derived(game?.round);
	const name = (seat: number | null | undefined) => game?.players[seat ?? -1] ?? '';
	const draws = $derived(rules.clues.by === 'draw');

	let line = $state<number[]>([]);
	let wordShown = $state(false);
	/** The guess typed, while the vote's result shows. */
	let guess = $state<string>();
	/** The seat the table voted for, `null` for no one, before it is revealed. */
	let vote = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const table = $derived(game ? clueTableView({ ...freshClues(game), guess }) : undefined);
	const waiting = $derived.by(() => {
		if (!game || !round) return [];
		// One phone, so one player looks at a time.
		if (round.phase === 'deal') return seeing === undefined ? [] : [seeing];
		return cluesWaitingOn(freshClues(game));
	});

	function go(next: ClueGame) {
		store.set(next);
		line = [];
		vote = undefined;
	}
	function judged(typed: string) {
		if (!game) return;
		guess = typed.trim();
		go(guessed(game, sameWord(typed, game.round.word)));
	}
	function onward(next: ClueGame) {
		guess = undefined;
		wordShown = false;
		go(next);
	}
</script>

{#if game && round && table}
	<ClueTable
		{rules}
		{table}
		{waiting}
		card={seeing !== undefined && card ? dealt : undefined}
		onseat={round.phase === 'vote' ? (seat) => (vote = seat) : undefined}
		picked={vote}
	>
		{#snippet pad()}
			{#if table.now}
				<DrawingPad strokes={round.strokes} drawer={table.now.seat} bind:line />
			{:else}<DrawingPad strokes={round.strokes} />{/if}
		{/snippet}

		{#snippet turn()}
			{#if round.phase === 'word'}
				<p class="lead">{t('word-games.passTo')}</p>
				<p class="who"><PlayerBadge name={name(round.master)} /></p>
				<p class="lead">{t('word-games.masterTurn', { name: name(round.master) })}</p>
				<MasterWrites
					label={t('word-games.written')}
					onwrite={(category, word) => go(wordWritten(game, category, word))}
					testid={rules.id}
				/>
			{:else if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={round.dealt === cardSeats(game).length - 1}
					lastLabel={draws ? t('word-games.seenDraw') : undefined}
					onseen={() => go(seen(game))}
				/>
			{:else if table.now && draws}
				<p class="who" data-testid="{rules.id}-turn">
					{t('word-games.isDrawing', { name: name(table.now.seat) })}
				</p>
				<p class="lead">{t('word-games.oneLine')}</p>
				<div class="actions two">
					<Button icon="undo" disabled={!line.length} onclick={() => (line = [])}
						>{t('word-games.redraw')}</Button
					>
					<Button variant="accent" disabled={!line.length} onclick={() => go(lineDrawn(game, line))}
						>{t('word-games.lineDone')}</Button
					>
				</div>
			{:else if table.now}
				<p class="lead">
					{rules.vote.until === 'won' ? t('word-games.cluesIn') : t('word-games.clues')}
				</p>
				<div class="actions">
					<Button variant="accent" onclick={() => go(clueGiven(game))}
						>{table.now.last ? t('word-games.toVote') : t('word-games.nextPlayer')}</Button
					>
				</div>
			{:else if round.phase === 'vote'}
				{#if draws}
					<p class="who">{t('word-games.pointQuestion', { role: wanted(rules) })}</p>
				{/if}
				<SeatVoteTurn
					bind:vote
					revealLabel={rules.vote.until === 'won'
						? t('word-games.voteOut')
						: t('word-games.reveal', { role: wanted(rules) })}
					onvote={(seat) => go(voted(game, seat))}
				/>
			{:else if round.phase === 'guess' && table.out}
				{@const player = name(table.out.seat)}
				{#if rules.vote.until === 'won'}
					<GuessTurn
						name={player}
						mine
						ask={t('word-games.outGuess', { name: player, many: restOf(rules).many })}
						onguess={judged}
						testid={rules.id}
					/>
				{:else}
					{#if draws}
						<p class="who">
							{t('word-games.wasRole', {
								name: player,
								role: called(roleOf(rules, table.out.role))
							})}
						</p>
					{/if}
					<p class="lead">
						{draws
							? t('word-games.nameTheDrawing', { name: player })
							: t('word-games.guessAloud', { name: player })}
					</p>
					<!-- The word's line is kept in place, so nothing moves when it shows. -->
					<p class="word" data-testid="{rules.id}-word-shown">
						{wordShown ? t('word-games.theWordWas', { word: round.word }) : ''}
					</p>
					<div class="actions" class:two={wordShown}>
						{#if wordShown}
							<Button onclick={() => go(guessed(game, false))}>{t('word-games.guessWrong')}</Button>
							<Button variant="accent" onclick={() => go(guessed(game, true))}
								>{t('word-games.guessRight')}</Button
							>
						{:else}
							<Button variant="accent" onclick={() => (wordShown = true)}
								>{t('word-games.showWord')}</Button
							>
						{/if}
					</div>
				{/if}
			{:else}
				<ClueResult {rules} {table} />
				{#if round.phase === 'out'}
					<div class="actions">
						<Button variant="accent" onclick={() => onward(nextClues(game))}
							>{t('word-games.nextClueRound')}</Button
						>
					</div>
				{:else}
					<div class="actions two">
						<Button icon="add" href={resolve('/new-game')}>{t('word-games.newGame')}</Button>
						<Button
							variant="accent"
							disabled={!!table.end?.winners.length}
							onclick={() => onward(nextRound(game))}>{t('word-games.nextRound')}</Button
						>
					</div>
				{/if}
			{/if}
		{/snippet}
	</ClueTable>
{/if}

{#snippet dealt()}
	{#if card}
		<SecretCard name={name(seeing)}>
			<ClueCard {rules} {card} category={card.category} />
		</SecretCard>
	{/if}
{/snippet}

<style>
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
</style>
