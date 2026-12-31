<script lang="ts">
	import { promoLink, shownCode, type PromoCard } from '#lib/core/promo/promo.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import GiftCard from './GiftCard.svelte';

	/** A card with a code on it. It always says that it is a free promotion and its last day. */
	interface Props {
		card: PromoCard;
		code: string;
		/** As people read it; a picture of a card shows one its QR code doesn't open. */
		shown?: string;
		until: number | null;
	}
	let { card, code, shown = shownCode(code), until }: Props = $props();
</script>

<GiftCard
	{card}
	link={promoLink(location.origin, code)}
	label={t('codes.qr', { code: shown })}
	{shown}
	small={[
		promoLink(location.host, '').replace('#', ''),
		until === null ? t('codes.card.free') : t('codes.card.freeUntil', { date: intl.date(until) })
	]}
/>
