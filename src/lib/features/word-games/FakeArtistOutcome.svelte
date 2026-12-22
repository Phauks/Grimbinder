<script lang="ts">
	import type { FakeArtistTableView } from '#lib/core/word-games/fake-artist-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** How the round ended: the Fake Artist, the word, and who has won the game, if anyone has. */
	interface Props {
		table: FakeArtistTableView;
	}

	let { table }: Props = $props();
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
</script>

{#if table.end}
	<p class="who" data-testid="fake-artist-outcome">
		{t(`word-games.fakeOutcome.${table.end.outcome}`, { name: name(table.fake) })}
	</p>
	<p class="lead">{t('word-games.theWordWas', { word: table.word ?? '' })}</p>
	{#if table.end.winners.length}
		<p class="who" data-testid="fake-artist-winners">
			{t('word-games.wins', { names: table.end.winners.map(name).join(t('word-games.and')) })}
		</p>
	{/if}
{/if}
