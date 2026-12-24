<script lang="ts" module>
	/** A printable file the script's source publishes (a Carousel "Script PDF", a BotC Scripts upload). */
	export interface SourcePrint {
		label: string;
		url: string;
	}
</script>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import type { Shareable } from '#lib/features/scripts/share-codes.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';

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

	export function open() {
		if (script) choosing = true;
	}
</script>

{#if !button}<!-- opened from elsewhere -->{:else if labelled}
	<Button icon="print" onclick={open} disabled={!script}>{t('player.print')}</Button>
{:else}
	<IconButton icon="print" label={t('player.print')} onclick={open} disabled={!script} />
{/if}

<LazyDialog
	load={() => import('./PrintScriptDialogs.svelte')}
	bind:open={choosing}
	{script}
	{version}
	{sourcePrints}
	{rules}
	{share}
/>
