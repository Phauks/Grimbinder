<script lang="ts">
	import { onDestroy } from 'svelte';
	import { APP_NAME } from '#lib/core/brand.ts';
	import type { GameFile } from '#lib/core/modes/types.ts';
	import type { PdfPage } from '#lib/core/print/image-pdf.ts';
	import {
		CARD_SIZES,
		countOf,
		pageGrid,
		pieceFiles,
		printPixels,
		TOKEN_GAP,
		TOKEN_SIZE,
		type CardSize,
		type PrintedGame
	} from '#lib/core/print/print-game.ts';
	import type { ZipEntry } from '#lib/core/record/zip.ts';
	import type { PageSize } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadBlob, fileNameFor } from '#lib/ui/download.ts';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { homeSheets } from './home-sheets.ts';
	import PrintStage, { type PrintFault, type PrintPiece } from './PrintStage.svelte';
	import { rulesBlocks } from './rules-text.ts';

	/**
	 * A game's cards, tokens and rules as files to print (plan M258; Trevor, 2027-01-01: "making it
	 * easy to export a game to something like the Game Crafter"). Everything is drawn on this
	 * device, and nothing is sent anywhere.
	 */
	interface Props {
		to: 'crafter' | 'makers' | 'home';
		game: GameFile;
		printed: PrintedGame;
		size: CardSize;
		paper: PageSize;
		/** The paper's size in inches. */
		paperInches: readonly [number, number];
		onClose: () => void;
	}
	let {
		to,
		game,
		printed,
		size = $bindable(),
		paper = $bindable(),
		paperInches,
		onClose
	}: Props = $props();

	const SIZES = Object.keys(CARD_SIZES) as CardSize[];
	const PAPERS: PageSize[] = ['letter', 'a4'];
	/** What a printer's rule sheets are: US Letter, in inches. */
	const LETTER = [8.5, 11] as const;

	const cards = $derived(countOf(printed.cards));
	const tokens = $derived(countOf(printed.tokens));
	const cardGrid = $derived(pageGrid(paperInches, CARD_SIZES[size]));
	const tokenGrid = $derived(pageGrid(paperInches, TOKEN_SIZE, TOKEN_GAP));
	const pixels = (piece: { width: number; height: number }) => {
		const { width, height } = printPixels(piece);
		return t('print-export.pixels', { width: String(width), height: String(height) });
	};
	const pagesOf = (pieces: number, grid: { places: unknown[] }) =>
		t('print-export.pages', { count: Math.ceil(pieces / grid.places.length) });
	/** What the files hold. */
	const parts = $derived([
		{
			name: t('print-export.cards', { count: cards }),
			is: to === 'home' ? pagesOf(cards, cardGrid) : pixels(CARD_SIZES[size])
		},
		{
			name: t('print-export.tokens', { count: tokens }),
			is: to === 'home' ? pagesOf(tokens, tokenGrid) : pixels(TOKEN_SIZE)
		},
		{ name: t('print-export.rules'), is: t('print-export.pdf') },
		...(to === 'home' ? [] : [{ name: t('print-export.back'), is: pixels(CARD_SIZES[size]) }])
	]);

	let stage = $state<PrintStage>();
	let drawing = $state(false);
	let done = $state(0);
	let status = $state('');
	let gone = false;
	onDestroy(() => (gone = true));
	/** Every picture once, the back of the cards, and the rules. */
	const all = $derived(printed.cards.length + printed.tokens.length + 2);

	/** The first few names, then how many more. */
	function listed(names: string[]): string {
		const few = names.slice(0, 3).join(', ');
		const count = names.length - 3;
		return count > 0 ? t('print-export.andMore', { names: few, count }) : few;
	}

	/** What to look at before paying for a print, the worst first. */
	function outcome({ missing, cut, blurry }: Record<PrintFault, string[]>): string {
		if (missing.length) return t('print-export.missing', { names: listed(missing) });
		if (cut.length) return t('print-export.wordsCut', { names: listed(cut) });
		return blurry.length ? t('print-export.blurry', { names: listed(blurry) }) : '';
	}

	class Closed extends Error {}

	async function pdfOf(pages: readonly PdfPage[]): Promise<Uint8Array<ArrayBuffer>> {
		const { imagePdf } = await import('#lib/core/print/image-pdf.ts');
		return imagePdf(pages, {
			title: game.name,
			author: game.authors?.map(({ title }) => title).join(', '),
			creator: APP_NAME
		}) as Uint8Array<ArrayBuffer>;
	}

	/** How to order it, for the printer the files are for. */
	function readMe(): string {
		const lines =
			to === 'crafter'
				? [
						t('print-export.crafter.parts', {
							deck: CARD_SIZES[size].crafterName,
							tokens: TOKEN_SIZE.crafterName
						}),
						t('print-export.crafter.cards'),
						t('print-export.crafter.back'),
						t('print-export.crafter.tokens'),
						t('print-export.crafter.rules')
					]
				: [
						t('print-export.makers.cards', {
							size: t(`print-export.size.${size}`),
							count: cards
						}),
						t('print-export.makers.back'),
						t('print-export.makers.tokens'),
						t('print-export.makers.rules')
					];
		const steps = lines.map((line, i) => `${i + 1}. ${line}`);
		return [game.name, '', ...steps, '', t('print-export.rights'), ''].join('\r\n');
	}

	interface Drawn {
		cards: Blob[];
		tokens: Blob[];
		rules: PdfPage[];
		back?: Blob;
	}

	async function zipOf(drawn: Drawn): Promise<Blob> {
		const { zipStored } = await import('#lib/core/record/zip.ts');
		const modified = new Date();
		const entries: ZipEntry[] = [];
		const add = (name: string, data: Uint8Array<ArrayBuffer>) =>
			entries.push({ name, data, modified });
		const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
		const crafter = to === 'crafter';
		const addAll = async (folder: string, files: string[][], pictures: Blob[]) => {
			for (const [i, names] of files.entries()) {
				const data = await bytes(pictures[i]);
				for (const name of names) add(`${folder}/${name}`, data);
			}
		};
		await addAll(
			t('print-export.file.cards'),
			pieceFiles(
				printed.cards.map(({ character, copies }) => ({ name: character.name, copies })),
				crafter ? 'face' : undefined
			),
			drawn.cards
		);
		await addAll(
			t('print-export.file.tokens'),
			pieceFiles(
				printed.tokens.map(({ character, words, copies }) => ({
					// eslint-disable-next-line grim/names-as-badges -- the name of a file
					name: `${character.name} ${words}`,
					copies
				})),
				crafter ? 'all' : undefined
			),
			drawn.tokens
		);
		if (drawn.back) add(`${t('print-export.file.back')}.png`, await bytes(drawn.back));
		add(`${t('print-export.file.rules')}.pdf`, await pdfOf(drawn.rules));
		add(`${t('print-export.file.readMe')}.txt`, new TextEncoder().encode(readMe()));
		return new Blob(zipStored(entries), { type: 'application/zip' });
	}

	/** Cards, then tokens, then the rules: one file to print. */
	async function homePdf(drawn: Drawn): Promise<Blob> {
		const look = getComputedStyle(document.documentElement);
		const colours = {
			paper: look.getPropertyValue('--print-paper'),
			cut: look.getPropertyValue('--print-rule')
		};
		const copies = (pieces: readonly { copies: number }[], pictures: Blob[]) =>
			pieces.flatMap(({ copies: n }, i) => Array.from({ length: n }, () => pictures[i]));
		const paperSize = paperInches;
		const pages = [
			...(await homeSheets(copies(printed.cards, drawn.cards), {
				paper: paperSize,
				piece: CARD_SIZES[size],
				grid: cardGrid,
				colours
			})),
			...(await homeSheets(copies(printed.tokens, drawn.tokens), {
				paper: paperSize,
				piece: TOKEN_SIZE,
				grid: tokenGrid,
				round: true,
				colours
			})),
			...drawn.rules
		];
		return new Blob([await pdfOf(pages)], { type: 'application/pdf' });
	}

	async function download(): Promise<void> {
		if (drawing || !stage) return;
		drawing = true;
		done = 0;
		status = '';
		/** The names on the pieces with each fault. */
		const faults: Record<PrintFault, string[]> = { missing: [], blurry: [], cut: [] };
		const draw = async (piece: PrintPiece): Promise<Blob> => {
			if (gone || !stage) throw new Closed();
			const { blob, fault } = await stage.picture(piece);
			const name = piece.character?.name ?? game.name;
			if (fault && !faults[fault].includes(name)) faults[fault].push(name);
			done++;
			return blob;
		};
		try {
			const drawn: Drawn = { cards: [], tokens: [], rules: [] };
			if (to !== 'home') drawn.back = await draw({});
			for (const { character } of printed.cards) drawn.cards.push(await draw({ character }));
			for (const { character, words } of printed.tokens)
				drawn.tokens.push(await draw({ character, words }));
			if (gone || !stage) return;
			drawn.rules = await stage.rules(rulesBlocks(game), to === 'home' ? paperInches : LETTER);
			const file = to === 'home' ? await homePdf(drawn) : await zipOf(drawn);
			if (gone) return;
			downloadBlob(fileNameFor(game.name, 'game', to === 'home' ? 'pdf' : 'zip'), file);
			status = outcome(faults);
		} catch (error) {
			if (gone || error instanceof Closed) return;
			console.error('Print export', error);
			status = t('print-export.failed');
		} finally {
			drawing = false;
		}
	}
</script>

<div class="print" data-testid="print-export">
	<div class="choices">
		<Select
			label={t('print-export.size')}
			value={size}
			disabled={drawing}
			options={SIZES.map((value) => ({ value, label: t(`print-export.size.${value}`) }))}
			onChange={(next) => (size = next)}
		/>
		<Select
			label={t('print-export.paper')}
			value={paper}
			disabled={drawing || to !== 'home'}
			options={PAPERS.map((value) => ({ value, label: t(`print-export.paper.${value}`) }))}
			onChange={(next) => (paper = next)}
		/>
	</div>
	<dl>
		{#each parts as { name, is } (name)}
			<dt>{name}</dt>
			<dd>{is}</dd>
		{/each}
	</dl>
	<!-- Always there, so nothing moves as it starts, ends or fails. -->
	<div class="progress">
		<Meter have={drawing ? done : 0} of={all} />
		<p role="status" data-testid="print-export-status">
			{drawing ? t('print-export.drawing', { done, all }) : status}
		</p>
	</div>
	<ModalActions
		onCancel={onClose}
		onConfirm={() => void download()}
		disabled={drawing}
		confirmLabel={t('library.action.download')}
		confirmIcon="download"
	/>
</div>

<PrintStage bind:this={stage} game={game.name} {size} />

<style>
	.print {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	.choices {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--space-3);
	}
	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-content: start;
		gap: var(--space-2) var(--space-4);
		/* As tall as four parts, so a print at home with three moves nothing. */
		min-height: calc(4lh + 3 * var(--space-2));
		margin: 0;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
		color: var(--on-surface-muted);
		text-align: end;
	}
	.progress {
		display: grid;
		gap: var(--space-2);
	}
	p {
		min-height: 2lh;
		margin: 0;
	}
</style>
