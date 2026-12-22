<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * What a card says in a game of roles where some know the word (Insider, Werewords): the
	 * player's role, their office if everyone knows it, the word, and who is with them.
	 */
	interface Props {
		role: string;
		/** What everyone knows them as, their role then a secret beside it. */
		office?: string;
		word?: string;
		/** The other werewolf. */
		pack?: string;
	}

	let { role, office, word, pack }: Props = $props();
</script>

<span class="kind">{t('word-games.youAre')}</span>
{#if office}
	<strong>{office}</strong>
	<span class="kind">{t('word-games.secretRole')}</span>
{/if}
<strong>{role}</strong>
{#if word}<span class="kind">{t('word-games.theWord')}</span><strong>{word}</strong>{/if}
{#if pack}<span class="kind">{t('word-games.otherWerewolf')}</span><strong>{pack}</strong>{/if}
