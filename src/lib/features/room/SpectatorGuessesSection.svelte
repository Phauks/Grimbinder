<script lang="ts">
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { isTraveller, seatsInOrder } from '#lib/core/model/index.ts';
	import { guessQuestion } from '#lib/core/rules/spectator-guesses.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import { spectatorGuesses } from './spectator-guesses.svelte.ts';

	/**
	 * What the spectators guessed, for the Storyteller once the game is over (plan M174), under
	 * the players' feedback.
	 */
	interface Props {
		game: OpenGame;
	}

	let { game }: Props = $props();

	const guessed = $derived(spectatorGuesses.read(game.game.gameId));
	const seats = $derived(
		seatsInOrder(game.game).map(({ seatId, playerName }, i) => ({
			seatId,
			seatNumber: i + 1,
			playerName
		}))
	);
	const ruleset = $derived(rulesetOf(game.game.script));
	const dealt = $derived(
		seats.filter((s) => !isTraveller(game.game, s.seatId, game.characters)).length
	);
	const question = $derived(guessQuestion(ruleset, dealt));
</script>

{#if question}
	<div data-testid="spectator-guesses">
		<Collapsible
			title={t('guesses.title')}
			storageKey="spectator-guesses"
			pinned={false}
			count={guessed.length}
			empty={guessed.length === 0}
		>
			{#await import('./GuessResults.svelte') then { default: GuessResults }}
				<GuessResults {guessed} {seats} {question} {ruleset} finished={game} />
			{/await}
		</Collapsible>
	</div>
{/if}
