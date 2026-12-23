<script lang="ts">
	import type { ClueTableView } from '#lib/core/word-games/clues-party.ts';
	import { called, oddRoles, restOf, type WordRules } from '#lib/core/word-games/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { endText } from './clue-text.ts';

	/**
	 * What a vote led to, once it is counted: a wrong guess while play goes on, or the round's
	 * words at its end, and who has won the game, if anyone has. How the round ended is said in
	 * the middle of the table, or here when a drawing is there.
	 */
	interface Props {
		rules: WordRules;
		table: ClueTableView;
	}

	let { rules, table }: Props = $props();
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const nearRole = $derived(oddRoles(rules).find((role) => role.card === 'near'));
</script>

{#if table.end}
	{#if rules.clues.by === 'draw'}
		<p class="who" data-testid="{rules.id}-outcome">{endText(rules, table)}</p>
	{/if}
	<p class="lead">
		{#if table.end.near && nearRole}
			{t('word-games.words2', {
				many: restOf(rules).many,
				word: table.word ?? '',
				role: called(nearRole),
				near: table.end.near
			})}
		{:else if table.guess !== undefined}
			{t('word-games.guessed', {
				name: name(table.out?.seat),
				guess: table.guess,
				word: table.word ?? ''
			})}
		{:else}
			{t('word-games.theWordWas', { word: table.word ?? '' })}
		{/if}
	</p>
	{#if table.end.winners.length}
		<p class="who" data-testid="{rules.id}-winners">
			{t('word-games.wins', { names: table.end.winners.map(name).join(t('word-games.and')) })}
		</p>
	{/if}
{:else if table.out && table.guess !== undefined}
	<p class="lead" data-testid="{rules.id}-guessed">
		{t('word-games.guessedWrong', { name: name(table.out.seat), guess: table.guess })}
	</p>
{/if}
