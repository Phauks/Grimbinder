<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * What an artist's card says in A Fake Artist Goes to New York: the word, or that they are
	 * the Fake Artist, and the category when there is one.
	 */
	interface Props {
		card: { fake: boolean; category?: string; word?: string };
	}

	let { card }: Props = $props();
</script>

<span class="kind">{card.fake ? t('word-games.youAre') : t('word-games.yourWord')}</span>
<strong>{card.fake ? t('word-games.fakeArtist') : card.word}</strong>
{#if card.category}<span class="kind">{card.category}</span>{/if}
