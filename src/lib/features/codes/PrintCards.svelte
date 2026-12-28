<script lang="ts">
	import { tick } from 'svelte';
	import { cardPages, CARD_MM, cardSheet } from '#lib/core/promo/card-sheet.ts';
	import { shownCode, type PromoDetails } from '#lib/core/promo/promo.ts';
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
	import PrintRoot, { printPage } from '#lib/ui/print/PrintRoot.svelte';
	import CountField from './CountField.svelte';
	import GiftCard from './GiftCard.svelte';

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
	const start = $derived(settings?.make.kind === 'separate' ? settings.make.start : undefined);
	const unused = $derived(promo?.codes.filter(({ used }) => !used) ?? []);
	const codes = $derived.by(() => {
		if (!promo) return [];
		if (start === undefined) return Array.from({ length: copies }, () => promo!.codes[0].code);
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
		await printPage({
			title: settings.name,
			page: `size: ${paper === 'a4' ? 'A4' : 'letter'}; margin: 0;`
		});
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

{#snippet page(cards: readonly string[])}
	{@const [width, height] = PAPER_MM[paper]}
	<div
		class="page"
		style:--paper-width="{width}mm"
		style:--paper-height="{height}mm"
		style:aspect-ratio="{width} / {height}"
		style:grid-template-columns="repeat({sheet.columns}, {(CARD_MM[size][0] / width) * 100}%)"
		data-testid="card-page"
	>
		{#if settings}
			{#each cards as code, i (i)}
				<GiftCard
					card={settings.card}
					{code}
					shown={shownCode(code, start)}
					until={settings.until}
				/>
			{/each}
		{/if}
	</div>
{/snippet}

<Dialog bind:open title={t('codes.print')} size="wide">
	{#if promo}
		<div class="print">
			<div class="choices">
				{#if start === undefined}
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
			<div class="preview">{@render page(pages[0] ?? [])}</div>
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
		<div class="paper">
			{#each pages as cards, i (i)}{@render page(cards)}{/each}
		</div>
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
	.page {
		display: grid;
		place-content: center;
		box-sizing: border-box;
		width: 100%;
		overflow: hidden;
		background: var(--print-paper);
	}
	/* Where to cut, also between two dark cards. */
	.page > :global(*) {
		outline: 0.05em dashed var(--print-muted);
	}
	/* The paper itself, a hair shorter so that nothing runs on to a page of its own. */
	.paper .page {
		width: var(--paper-width);
		height: calc(var(--paper-height) - 1mm);
		break-after: page;
		break-inside: avoid;
	}
	.paper .page:last-child {
		break-after: auto;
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
