<script lang="ts">
	import type { SpyfallSeatView } from '#lib/core/word-games/spyfall-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** What a Spyfall card says: the place and a role there, or that they are the Spy. */
	let { card }: { card: SpyfallSeatView['card'] } = $props();
</script>

{#if card.spy}
	<span class="kind">{t('word-games.youAre')}</span>
	<strong>{t('word-games.spy')}</strong>
	<span class="kind">{t('word-games.findPlace')}</span>
{:else}
	<span class="kind">{t('word-games.place')}</span>
	<strong>{card.place}</strong>
	<span class="kind">{t('word-games.yourRole', { role: card.role })}</span>
{/if}
