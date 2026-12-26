<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import {
		guessAnswer,
		guessCounts,
		scoreGuesses,
		type GuessQuestion,
		type ScoredGuess
	} from '#lib/core/rules/spectator-guesses.ts';
	import type { GuessResult } from '#lib/core/sync/room-guesses.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { FinishedGame } from './guess-answer.ts';

	/**
	 * What the spectators guessed, once the game is over (plan M174): in a player's pane and in
	 * the Storyteller's Session. Who was right shows once this device has the finished grimoire;
	 * until then only who was picked.
	 */
	interface Props {
		guessed: readonly GuessResult[];
		seats: readonly { seatId: SeatId; seatNumber: number; playerName?: PlayerName }[];
		question: GuessQuestion;
		ruleset: Ruleset;
		finished?: FinishedGame;
	}

	let { guessed, seats, question, ruleset, finished }: Props = $props();

	const answer = $derived(
		finished && guessAnswer(finished.game, finished.characters, ruleset, question)
	);
	const counts = $derived(guessCounts(guessed));
	const ranked = $derived(answer && scoreGuesses(guessed, answer));
	const seatOf = (id: SeatId) => seats.find((s) => s.seatId === id);

	function line({ right, found, since }: ScoredGuess): string {
		const of = t('guesses.rightOf', { right, total: answer?.team.length ?? 0 });
		if (!right) return of;
		const when = t('guesses.since', { when: phaseText(since) });
		return found && question.lead
			? t('guesses.found', { of, lead: typeLabel(question.lead), when })
			: t('guesses.rightSince', { of, when });
	}
</script>

<div class="results" data-testid="guess-results">
	<PageSection title={t('guesses.results')} level={3}>
		{#snippet aside()}<span class="muted">{t('guesses.count', { count: guessed.length })}</span
			>{/snippet}
		<ul class="rows">
			{#each counts as { seatId, count } (seatId)}
				{@const seat = seatOf(seatId)}
				{@const hidden = answer?.team.includes(seatId)}
				{@const character = hidden ? finished?.game.seats[seatId]?.characterId : undefined}
				<li class="share" data-testid="guess-share">
					<span class="who"
						>{#if seat?.playerName}<PlayerBadge name={seat.playerName} />{:else}{t('common.seat', {
								number: seat?.seatNumber ?? 0
							})}{/if}{#if character}<CharacterPiece
								template="badge"
								characterId={character}
								character={finished?.characters.get(character)}
								interactive={false}
							/>{/if}</span
					>
					<span class="count">{t('guesses.of', { count, total: guessed.length })}</span>
					<span class="meter" data-hidden={hidden || undefined}
						><span style:inline-size="{(count / guessed.length) * 100}%"></span></span
					>
				</li>
			{:else}
				<NoneState as="li" icon="watchers" text={t('none.guesses')} />
			{/each}
		</ul>
	</PageSection>
	{#if ranked?.length}
		<PageSection title={t('guesses.best')} level={3}>
			<ol class="rows" data-testid="guess-best">
				{#each ranked as guess, i (i)}
					<li>
						<span class="name"
							>{guess.mine ? t('guesses.you') : (guess.name ?? t('room.players.spectator'))}</span
						>
						<span class="muted end">{line(guess)}</span>
					</li>
				{/each}
			</ol>
		</PageSection>
	{/if}
</div>

<style>
	.results {
		display: grid;
		gap: var(--space-4);
		padding-block-start: var(--space-2);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows > li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-block-size: var(--tap-target);
		border-block-end: var(--card-border);
	}
	.rows > li:last-child {
		border-block-end: 0;
	}
	.rows > .share {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--space-2);
		padding-block: var(--space-2);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-inline-size: 0;
	}
	.count {
		font-variant-numeric: tabular-nums;
	}
	.meter {
		grid-column: 1 / -1;
		block-size: 0.375rem;
		border-radius: var(--radius-full);
		background: var(--surface-hover);
		overflow: hidden;
	}
	.meter > span {
		display: block;
		block-size: 100%;
		background: var(--on-surface-muted);
	}
	.meter[data-hidden] > span {
		background: var(--evil);
		forced-color-adjust: none;
	}
	.name {
		min-inline-size: 0;
		overflow-wrap: anywhere;
		font-weight: var(--font-control-weight);
	}
	.end {
		margin-inline-start: auto;
		text-align: end;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
