<script lang="ts">
	import type { WerewordsSeatView } from '#lib/core/word-games/werewords-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import RoleCard from './RoleCard.svelte';

	/** What a Werewords card says: the secret role, and the Mayor's office beside it. */
	interface Props {
		card: WerewordsSeatView['card'];
		players: readonly string[];
	}

	let { card, players }: Props = $props();
</script>

<RoleCard
	role={t(`word-games.role.${card.role}`)}
	office={card.mayor ? t('word-games.mayor') : undefined}
	word={card.word}
	pack={card.pack?.map((seat) => players[seat] ?? '').join(t('word-games.and'))}
/>
