<script lang="ts">
	import type { UndercoverTableView } from '#lib/core/word-games/undercover-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** What a vote led to: Mr. White's wrong guess while play goes on, or both words at the end. */
	let { table }: { table: UndercoverTableView } = $props();
</script>

{#if table.end}
	<p class="lead">
		{t('word-games.words2', { civilian: table.end.civilian, undercover: table.end.undercover })}
	</p>
{:else if table.out && table.guess !== undefined}
	<p class="lead" data-testid="undercover-guessed">
		{t('word-games.guessedWrong', {
			name: table.players[table.out.seat] ?? '',
			guess: table.guess
		})}
	</p>
{/if}
