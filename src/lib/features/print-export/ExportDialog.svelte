<script lang="ts">
	import { gameFileRuleset } from '#lib/core/modes/games.ts';
	import type { GameFile } from '#lib/core/modes/types.ts';
	import { printedGame, type CardSize } from '#lib/core/print/print-game.ts';
	import {
		PAPER_MM,
		playerSettings,
		type PageSize
	} from '#lib/features/player/player-settings.svelte.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import TableExport from '#lib/features/tabletop-simulator/TableExport.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { EXPORT_TO, notPrintable, type ExportTo } from './export-to.ts';
	import PrintExport from './PrintExport.svelte';
	import PrintPreview from './PrintPreview.svelte';

	/**
	 * Takes a game out of the app to play with real cards or on another table (plan M258; Trevor,
	 * 2027-01-01, picked the download and sending it straight there; sending waits for a key from
	 * The Game Crafter). Mount it only while open: it reads the page in the game's own words.
	 */
	let { open = $bindable(), game }: { open?: boolean; game: GameFile } = $props();

	const ruleset = $derived(gameFileRuleset(game));
	useGameWords(() => ruleset);

	const refused = $derived(notPrintable(game));
	let picked = $state<ExportTo>();
	const to = $derived<ExportTo>(picked ?? (refused ? 'table' : 'crafter'));
	let size = $state<CardSize>('poker');
	let paper = $state<PageSize>(playerSettings.current.print.pageSize);
	const paperInches = $derived<readonly [number, number]>([
		PAPER_MM[paper][0] / 25.4,
		PAPER_MM[paper][1] / 25.4
	]);
	const printed = $derived(printedGame(game));
	const close = () => (open = false);
</script>

<Dialog
	bind:open
	title={t('print-export.title', { name: game.name })}
	size="wide"
	asideColumn="17.5rem"
>
	{#snippet aside()}
		<PrintPreview {to} cards={printed.cards} game={game.name} {size} paper={paperInches} />
	{/snippet}
	<div class="export" data-testid="export-game">
		<ChoiceGroup
			label={t('print-export.for')}
			layout="list"
			value={to}
			options={EXPORT_TO.map((value) => ({
				value,
				label: t(`print-export.for.${value}`),
				disabled: !!refused && value !== 'table'
			}))}
			onChange={(next) => (picked = next)}
		/>
		{#if refused}<p>{t(`print-export.not.${refused}`)}</p>{/if}
		{#if to === 'table'}
			<TableExport {game} onClose={close} />
		{:else}
			<PrintExport {to} {game} {printed} bind:size bind:paper {paperInches} onClose={close} />
		{/if}
	</div>
</Dialog>

<style>
	.export {
		--choice-list-height: auto;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	p {
		margin: 0;
	}
</style>
