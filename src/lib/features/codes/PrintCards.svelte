<script lang="ts">
	import { tick } from 'svelte';
	import { cardPages, cardSheet } from '#lib/core/promo/card-sheet.ts';
	import type { PromoDetails } from '#lib/core/promo/promo.ts';
	import {
		PAGE_SIZES,
		PAPER_MM,
		playerSettings,
		type PageSize
	} from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PrintRoot from '#lib/ui/print/PrintRoot.svelte';
	import CardPage, { printCards } from './CardPage.svelte';
	import CountField from './CountField.svelte';
	import PromoCard from './PromoCard.svelte';

	/** Prints a code's cards, as many on a page as fit, beside how the first page looks. */
	let open = $state(false);
	let promo = $state.raw<PromoDetails>();
	let paper = $state<PageSize>('letter');
	let which = $state<'unused' | 'all'>('unused');
	/** Of one code to share: how many of the same card. */
	let copies = $state(1);
	let printing = $state(false);

	/** The most copies of one card at a time, as many as a batch has codes. */
	const MAX_COPIES = 2000;

	export function show(details: PromoDetails): void {
		promo = details;
		paper = playerSettings.current.print.pageSize;
		which = details.codes.some(({ used }) => !used) ? 'unused' : 'all';
		copies = cardSheet(details.settings.card.size, PAPER_MM[paper]).perPage;
		open = true;
	}

	const settings = $derived(promo?.settings);
	/** One code for everyone goes on as many cards as they say. */
	const shared = $derived(settings?.make.kind === 'shared');
	const unused = $derived(promo?.codes.filter(({ used }) => !used) ?? []);
	const codes = $derived.by(() => {
		if (!promo) return [];
		if (shared) return Array.from({ length: copies }, () => promo!.codes[0].code);
		return (which === 'unused' ? unused : promo.codes).map(({ code }) => code);
	});
	const size = $derived(settings?.card.size ?? 'card');
	const sheet = $derived(cardSheet(size, PAPER_MM[paper]));
	const pages = $derived(cardPages(codes, sheet));

	async function print(): Promise<void> {
		if (!settings || printing) return;
		printing = true;
		await tick();
		await document.fonts.ready;
		await printCards(settings.name, paper);
		printing = false;
		open = false;
	}
</script>

{#snippet counted({ value, label }: { value: 'unused' | 'all'; label: string })}
	<span class="counted">
		{label}
		<CountBadge count={value === 'unused' ? unused.length : (promo?.codes.length ?? 0)} />
	</span>
{/snippet}

{#snippet page(cards: readonly string[], printed: boolean)}
	<CardPage {paper} {size} {printed} count={sheet.columns}>
		{#if settings}
			{#each cards as code, i (i)}
				<PromoCard card={settings.card} {code} until={settings.until} />
			{/each}
		{/if}
	</CardPage>
{/snippet}

<Dialog bind:open title={t('codes.print')} size="wide">
	{#if promo}
		<div class="print">
			<div class="choices">
				{#if shared}
					<CountField
						label={t('codes.print.copies')}
						value={copies}
						max={MAX_COPIES}
						onChange={(count) => (copies = count ?? 0)}
						needed
					/>
				{:else}
					<Select
						label={t('codes.print.which')}
						value={which}
						options={[
							{ value: 'unused', label: t('codes.print.unused') },
							{ value: 'all', label: t('codes.print.all') }
						]}
						item={counted}
						selected={counted}
						onChange={(value) => (which = value)}
					/>
				{/if}
				<Select
					label={t('player.printPageSize')}
					value={paper}
					options={PAGE_SIZES.map((value) => ({
						value,
						label: t(`player.printPageSize.${value}`)
					}))}
					onChange={(value) => (paper = value)}
				/>
				<p>{t('codes.print.pages', { count: pages.length })}</p>
			</div>
			<div class="preview">{@render page(pages[0] ?? [], false)}</div>
		</div>
	{/if}
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={print}
			disabled={printing || !codes.length}
			confirmLabel={t('player.printConfirm')}
			confirmIcon="print"
		/>
	{/snippet}
</Dialog>

{#if printing}
	<PrintRoot>
		{#each pages as cards, i (i)}{@render page(cards, true)}{/each}
	</PrintRoot>
{/if}

<style>
	.print,
	.choices {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}
	.counted {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.preview {
		justify-self: center;
		width: min(100%, 24rem);
	}
	@media (min-width: 40rem) {
		.print {
			grid-template-columns: 15rem minmax(0, 1fr);
		}
	}
</style>
