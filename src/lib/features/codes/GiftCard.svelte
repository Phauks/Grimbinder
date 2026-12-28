<script lang="ts">
	import { promoLink, type PromoCard } from '#lib/core/promo/promo.ts';
	import { CARD_MM } from '#lib/core/promo/card-sheet.ts';
	import LogoArt from '#lib/features/shell/LogoArt.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import QrCode from '#lib/ui/primitives/QrCode.svelte';

	/**
	 * A card with a code on it, as it is printed and as New Code shows it: every size on it is a
	 * share of its own width. It always says that it is a free promotion and its last day.
	 */
	interface Props {
		card: PromoCard;
		/** As its QR code holds it, and as people read it. */
		code: string;
		shown: string;
		until: number | null;
	}
	let { card, code, shown, until }: Props = $props();

	const [width, height] = $derived(CARD_MM[card.size]);
	/** The code stays on one line, however long it is. */
	const codeSize = $derived(
		Math.min(4.4, (card.size === 'sticker' || !card.qr ? 130 : 78) / shown.length)
	);
</script>

<div
	class="gift-card {card.look} {card.size}"
	class:plain={!card.qr}
	style:aspect-ratio="{width} / {height}"
	style:--code-size="{codeSize}cqi"
	data-testid="gift-card"
>
	<div class="face">
		<div class="words">
			<div class="logo">
				{#if card.logo}<LogoArt />{/if}
			</div>
			<div>
				<p class="heading">{card.heading}</p>
				{#if card.line}<p class="line">{card.line}</p>{/if}
			</div>
			<div>
				<p class="code">{shown}</p>
				<p class="small">{promoLink(location.host, '').replace('#', '')}</p>
				<p class="small">
					{until === null
						? t('codes.card.free')
						: t('codes.card.freeUntil', { date: intl.date(until) })}
				</p>
			</div>
		</div>
		{#if card.qr}
			<div class="qr">
				<QrCode value={promoLink(location.origin, code)} label={t('codes.qr', { code: shown })} />
			</div>
		{/if}
	</div>
</div>

<style>
	.gift-card {
		container-type: inline-size;
		box-sizing: border-box;
		overflow: hidden;
		background: var(--gift-card-light);
		color: var(--gift-card-dark);
		print-color-adjust: exact;
	}
	.dark {
		background: var(--gift-card-dark);
		color: var(--gift-card-gold);
	}
	.gold {
		background: var(--gift-card-gold);
	}
	.face {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 33cqi;
		gap: 4cqi;
		align-items: center;
		box-sizing: border-box;
		height: 100%;
		padding: 6cqi;
	}
	.plain .face {
		grid-template-columns: minmax(0, 1fr);
	}
	.words {
		display: grid;
		align-content: space-between;
		height: 100%;
	}
	.logo {
		--logo-height: 13cqi;
		min-height: 13cqi;
	}
	p {
		margin: 0;
	}
	.heading {
		font-family: var(--font-heading);
		font-size: 5.2cqi;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}
	.line {
		font-size: 3.4cqi;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.code {
		font-size: var(--code-size);
		font-weight: 700;
		line-height: 1.5;
		white-space: nowrap;
	}
	.small {
		font-size: 2.6cqi;
		line-height: 1.4;
	}
	.qr {
		width: 100%;
	}
	.sticker .face {
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr) auto;
		justify-items: center;
		gap: 2cqi;
		padding: 5cqi;
		text-align: center;
	}
	.sticker .words {
		justify-items: center;
		width: 100%;
	}
	.sticker .qr {
		grid-row: 1;
		width: 38cqi;
	}
</style>
