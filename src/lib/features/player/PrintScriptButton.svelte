<script lang="ts" module>
	/** A printable file the script's source publishes (a Carousel "Script PDF", a BotC Scripts upload). */
	export interface SourcePrint {
		label: string;
		url: string;
	}
</script>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { tick } from 'svelte';
	import { scriptLogo, type LoadedScript } from '#lib/core/data/index.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import {
		printLinkFor,
		scriptShareable,
		type Shareable
	} from '#lib/features/scripts/share-codes.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type ScriptPrintSheetType from './ScriptPrintSheet.svelte';
	import { PAPER_MM, playerSettings } from './player-settings.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import { APP_NAME } from '#lib/core/brand.ts';
	import { downloadBlob, fileNameFor } from '#lib/ui/download.ts';
	import { screenshot } from '#lib/ui/screenshot.ts';

	/**
	 * Print opens the ways to print a script (Trevor, 2026-10-19: routes 1, 3 and 4 of
	 * print-routes.md): the source's own files, linked and never copied, and our own sheet, which works offline (front: characters; back: night order
	 * and player counts, or what the reader picks). How many to print is the print dialog's
	 * choice (Trevor, 2026-10-29). Used by /play, the board's Script and the Scripts page.
	 */
	interface Props {
		script: LoadedScript | undefined;
		/** The script's version, when its source has one; printed beside the author. */
		version?: string;
		/** Files the script's source publishes for printing; each is listed. */
		sourcePrints?: readonly SourcePrint[];
		/** A labelled button rather than an icon. */
		labelled?: boolean;
		/** The game mode and special rules, when printing from a game. */
		rules?: readonly PublicRule[];
		/** What Share links to, which the sheet's QR code opens too (M56); else the script itself. */
		share?: Shareable;
		/** False leaves out the button, for a screen opened from elsewhere (`open`: a Library item's ⋯). */
		button?: boolean;
	}

	let {
		script,
		version,
		sourcePrints = [],
		labelled = false,
		rules = [],
		share,
		button = true
	}: Props = $props();
	let choosing = $state(false);
	let printing = $state(false);
	/** The off-screen sheet is being pictured for a PDF, so it must be visible to the copy. */
	let capturing = $state(false);
	let root = $state<HTMLElement>();
	let sheet = $state<ScriptPrintSheetType>();

	/** The sheet itself, downloaded the first time a script is printed. */
	const loadSheet = () => import('./ScriptPrintSheet.svelte');
	/** And its settings, so a game opens without either. */
	const loadSettings = () => import('./PrintSettingsFields.svelte');

	/** Moves the printed sheet to the end of <body>, so print CSS can hide everything else. */
	function toBody(node: HTMLElement) {
		document.body.append(node);
		return { destroy: () => node.remove() };
	}

	/** The QR code's link: undefined while it is made, null when the script has none. */
	let qrLink = $state<string | null>();
	const qr = $derived(qrLink ?? undefined);
	let qrMade: Promise<void> | undefined;
	async function makeQrLink(from: LoadedScript) {
		qrLink = undefined;
		const link = await printLinkFor(share ?? scriptShareable(from), location.origin).catch(
			() => undefined
		);
		if (from === script) qrLink = link ?? null;
	}

	export function open() {
		if (!script) return;
		choosing = true;
		qrMade = makeQrLink(script);
	}

	// Our sheet opens its settings beside a live preview first (Trevor, 2026-10-19).
	let setting = $state(false);
	const printChoices = $derived(playerSettings.current.print);
	let preview = $state<ScriptPrintSheetType>();
	let previewWidth = $state(0);
	let previewPage = $state<HTMLElement>();
	/** The preview is the printed paper at its real size, zoomed down to the space it has. */
	const previewZoom = $derived(
		previewPage && previewWidth ? previewWidth / previewPage.offsetWidth : 1
	);
	/**
	 * The preview is drawn once the screen is up, and shows a spinner until it first fits: it
	 * used to be drawn and fitted before the screen opened, which felt like a freeze (Trevor,
	 * 2026-10-29: "it seems to lag a bit when opening").
	 */
	let drawn = $state(false);
	let laidOut = $state(false);
	$effect(() => {
		if (!setting || !preview) return;
		void JSON.stringify(printChoices);
		const sheet = preview;
		void tick()
			.then(() => sheet.fit())
			.then(() => (laidOut = true));
	});
	const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));
	async function openSettings() {
		choosing = false;
		drawn = false;
		laidOut = false;
		setting = true;
		// Two frames: the screen paints with its spinner before the sheet is built.
		await nextFrame();
		await nextFrame();
		drawn = true;
	}

	/** The paper and margins for the browser's print dialog, which only CSS can set. */
	function pageRule(): HTMLStyleElement {
		const style = document.createElement('style');
		const size = printChoices.pageSize === 'a4' ? 'A4' : 'letter';
		style.textContent = `@page { size: ${size}; margin: ${printChoices.margin}mm; }`;
		document.head.append(style);
		return style;
	}

	/** Draws the sheet off screen, icons loaded and each side fitted to its page. */
	async function draw() {
		printing = true;
		// A long script's code comes from our Worker: print with it, not before it.
		await qrMade;
		await tick();
		// Wait for the sheet's data and icons, so the page isn't printed half drawn.
		for (let i = 0; i < 50 && !root?.querySelector('[data-testid="print-sheet"]'); i++)
			await new Promise((r) => setTimeout(r, 100));
		// The sheet is drawn off screen, where lazy icons never load and decode() never settles:
		// load them now, and print after five seconds whatever is still missing.
		const images = [...(root?.querySelectorAll('img') ?? [])];
		for (const img of images) img.loading = 'eager';
		await Promise.race([
			Promise.all(images.map((img) => img.decode().catch(() => undefined))),
			new Promise((r) => setTimeout(r, 5000))
		]);
		// Each side on one page (Trevor, 2026-10-18).
		await sheet?.fit();
	}

	async function print() {
		if (!script || printing) return;
		choosing = false;
		setting = false;
		await draw();
		document.documentElement.classList.add('printing');
		const page = pageRule();
		// The browser's "Save as PDF" names the file, and titles it, after the page.
		const title = document.title;
		document.title = fileTitle();
		const done = () => {
			document.documentElement.classList.remove('printing');
			document.title = title;
			page.remove();
			printing = false;
		};
		window.addEventListener('afterprint', done, { once: true });
		window.print();
	}

	/** The script's name, with its version when it has one: what a saved file is called. */
	function fileTitle(): string {
		return [script?.name ?? '', version].filter(Boolean).join(' ');
	}

	/** Print sharp: about 300 dots an inch, at 96 CSS pixels an inch. */
	const PDF_SCALE = 3;

	/**
	 * Saves the sheet as a PDF file, so nobody has to find "Save as PDF" in the print dialog
	 * (Trevor, 2026-10-30). Each side is a picture of the drawn page, so it matches print. The
	 * Print screen stays open, its Download greyed, until the file is saved.
	 */
	async function download() {
		if (!script || printing) return;
		const title = fileTitle();
		const author = script.meta.author;
		try {
			await draw();
			// What writes the file downloads with the first one: a game opens without it.
			const [{ imagePdf }, { textRuns }] = await Promise.all([
				import('#lib/core/print/image-pdf.ts'),
				import('#lib/ui/text-runs.ts')
			]);
			capturing = true;
			await tick();
			const sides = [
				...(root?.querySelectorAll<HTMLElement>('[data-testid="print-sheet"] .page') ?? [])
			];
			const pages = [];
			for (const side of sides) {
				// The paper's white: the page itself is see-through, and a JPEG has no see-through.
				const paper = side.closest<HTMLElement>('[data-testid="print-sheet"]') ?? side;
				const picture = await screenshot(side, 'image/jpeg', {
					scale: PDF_SCALE,
					backgroundColor: getComputedStyle(paper).backgroundColor
				});
				const paperMm = PAPER_MM[printChoices.pageSize];
				const areaMm = paperMm[0] - 2 * printChoices.margin;
				pages.push({
					jpeg: new Uint8Array(await picture.arrayBuffer()),
					paperMm,
					marginMm: printChoices.margin,
					// Its words too, invisible, so they select and search (Trevor, 2026-10-30).
					text: textRuns(side, areaMm / side.getBoundingClientRect().width)
				});
			}
			const pdf = imagePdf(pages, {
				title,
				author: author || undefined,
				creator: APP_NAME
			});
			downloadBlob(
				fileNameFor(title, 'script', 'pdf'),
				new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' })
			);
			setting = false;
		} finally {
			capturing = false;
			printing = false;
		}
	}
</script>

{#if !button}<!-- opened from elsewhere -->{:else if labelled}
	<Button icon="print" onclick={open} disabled={!script}>{t('player.print')}</Button>
{:else}
	<IconButton icon="print" label={t('player.print')} onclick={open} disabled={!script} />
{/if}

<Dialog bind:open={choosing} title={t('player.print')}>
	<ul class="routes" data-testid="print-routes">
		<!-- External pages: the source's own files, never app routes. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		{#each sourcePrints as file (file.url)}
			<li>
				<a class="route" href={file.url} target="_blank" rel="noopener noreferrer">
					<Icon name="download" /><span>{file.label}</span>
				</a>
			</li>
		{/each}
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
		<li>
			<button type="button" class="route" onclick={openSettings} data-testid="print-here">
				<Icon name="print" /><span>{t('player.printHere')}</span>
			</button>
		</li>
	</ul>
</Dialog>

<!-- The settings and the preview each scroll in their own pane, side by side once there is
     room, the settings above the preview on a phone (Trevor, 2026-11-06). -->
<Dialog
	bind:open={setting}
	title={t('player.printSettings')}
	size="max"
	pinAside={false}
	asideColumn="minmax(min(50%, calc(26 * var(--u))), 1fr)"
>
	{#snippet aside()}
		{#await loadSettings() then { default: PrintSettingsFields }}<PrintSettingsFields
				hasLogo={!!script && !!scriptLogo(script)}
				hasRules={rules.length > 0}
				hasQr={qrLink !== null}
			/>{/await}
	{/snippet}
	<section class="preview" aria-label={t('player.printPreview')} bind:clientWidth={previewWidth}>
		{#if !laidOut}
			<p class="laying-out"><Spinner testid="print-laying-out" />{t('player.printLayingOut')}</p>
		{/if}
		{#if setting && drawn && script}
			<div
				class="paper"
				class:hidden={!laidOut}
				bind:this={previewPage}
				style:zoom={previewZoom}
				data-testid="print-preview"
			>
				{#await loadSheet() then { default: ScriptPrintSheet }}<ScriptPrintSheet
						bind:this={preview}
						{script}
						{version}
						{rules}
						settings={printChoices}
						{qr}
						preview
					/>{/await}
			</div>
		{/if}
	</section>
	{#snippet actions()}
		{#snippet downloadAction()}
			<Button icon="download" onclick={download} data-testid="print-download" disabled={printing}
				>{t('player.printDownload')}</Button
			>
		{/snippet}
		<ModalActions
			onCancel={() => (setting = false)}
			start={downloadAction}
			onConfirm={print}
			confirmLabel={t('player.printConfirm')}
			confirmIcon="print"
		/>
	{/snippet}
</Dialog>

{#if printing && script}
	<div class="print-root" class:capturing bind:this={root} use:toBody>
		{#await loadSheet() then { default: ScriptPrintSheet }}<ScriptPrintSheet
				bind:this={sheet}
				{script}
				{version}
				{rules}
				{qr}
				settings={printChoices}
			/>{/await}
	</div>
{/if}

<style>
	.preview {
		min-width: 0;
		overflow: hidden;
	}
	/* The paper at its printed size, so the fit matches print; zoomed to the pane. */
	.paper {
		width: max-content;
	}
	/* Laid out unseen until it first fits, so the reader never sees it jump. */
	.paper.hidden {
		visibility: hidden;
		height: 0;
		overflow: hidden;
	}
	.laying-out {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--on-surface-muted);
	}
	.routes {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.route {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
		touch-action: manipulation;
	}
	@media (hover: hover) {
		.route:hover {
			background: var(--surface-selected);
		}
	}
	/* Off screen while it is drawn; only the printed page shows it. */
	@media screen {
		.print-root {
			position: fixed;
			top: 0;
			left: -300vw;
			visibility: hidden;
		}
		/* Still off screen, but a copy of a hidden page is blank. */
		.print-root.capturing {
			visibility: visible;
		}
	}
	@media print {
		:global(html.printing body > *:not(.print-root)) {
			display: none !important;
		}
		/*
		 * The theme's backdrop (base.css) is fixed, so it is printed under every page, and its
		 * dark showed as a line along the sheet's top and left edges (Trevor, 2026-10-30).
		 */
		:global(html.printing body::before) {
			display: none !important;
		}
		/* A dark theme sets color-scheme: dark on <html>, which paints the page margins black. */
		:global(html.printing),
		:global(html.printing body) {
			color-scheme: light !important;
			background: var(--print-paper) !important;
		}
	}
</style>
