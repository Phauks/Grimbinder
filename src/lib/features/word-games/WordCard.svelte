<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * What a secret card says when all but one player share a word (Imposter, A Fake Artist Goes
	 * to New York): the word, or the odd one out's name, and the category when there is one.
	 */
	interface Props {
		/** The odd one out's name, on their own card. */
		odd?: string;
		word?: string;
		category?: string;
	}

	let { odd, word, category }: Props = $props();
</script>

<span class="kind">{odd ? t('word-games.youAreNamed') : t('word-games.yourWord')}</span>
<strong>{odd ?? word}</strong>
{#if category}<span class="kind">{category}</span>{/if}
