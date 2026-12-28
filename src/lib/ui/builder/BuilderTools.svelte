<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import JsonDialog from './JsonDialog.svelte';

	type MenuItems = ComponentProps<typeof Menu>['items'];

	/**
	 * The title row's tools on a builder page (Script builder, Character builder, Game designer), one look
	 * for every builder (component review, 2026-10-17): Save, anything extra (Share), then ⋯
	 * with the page's own items, Save as new, Open, Download and Clear (Trevor, 2026-12-18:
	 * three icons at most on a title row, the rest in ⋯), which a laptop's bar
	 * names File (Trevor, 2026-12-28).
	 */
	interface Props {
		/**
		 * Save and Save as new, here rather than in the form (Trevor, 2026-10-18: item controls
		 * in the header). Both always shown, so nothing moves; Save reads Saved once nothing has
		 * changed, and only a changed saved one can be copied.
		 */
		save?: {
			/** Something to save exists. */
			ready: boolean;
			/** What's on the builder is what is saved. */
			saved: boolean;
			/** It edits something already saved, so it can be saved as a new one. */
			editing: boolean;
			busy?: boolean;
			onSave: () => void;
			onSaveNew: () => void;
		};
		openLabel: string;
		openDisabled?: boolean;
		onOpen: () => void;
		downloadLabel: string;
		downloadDisabled?: boolean;
		/** Downloads at once; leave out to show `json` first (below). */
		onDownload?: () => void;
		/**
		 * The file, shown read only with Copy and Download before it is downloaded (Trevor,
		 * 2026-10-18: view the script's JSON first). Used when `onDownload` is left out.
		 */
		json?: unknown;
		fileName?: string;
		/** The shown file's title. */
		jsonTitle?: string;
		clearLabel: string;
		clearDisabled?: boolean;
		onClear: () => void;
		/** Icon buttons after Save, e.g. Share. */
		children?: Snippet;
		/** The page's own items, first in ⋯ (Script builder's Import and New character). */
		more?: MenuItems;
	}

	let {
		save,
		openLabel,
		openDisabled = false,
		onOpen,
		downloadLabel,
		downloadDisabled = false,
		onDownload,
		json,
		fileName = 'file.json',
		jsonTitle = '',
		clearLabel,
		clearDisabled = false,
		onClear,
		children,
		more = []
	}: Props = $props();
	let jsonOpen = $state(false);

	const items = $derived<MenuItems>([
		...more,
		...(save
			? [
					{
						value: 'save-new',
						label: t('common.saveNew'),
						icon: 'copy' as const,
						disabled: !save.ready || !save.editing || save.saved || save.busy,
						onSelect: save.onSaveNew
					}
				]
			: []),
		{ value: 'open', label: openLabel, icon: 'open', disabled: openDisabled, onSelect: onOpen },
		{
			value: 'download',
			label: downloadLabel,
			icon: 'download',
			disabled: downloadDisabled,
			onSelect: () => (onDownload ? onDownload() : (jsonOpen = true))
		},
		{
			value: 'clear',
			label: clearLabel,
			icon: 'remove',
			disabled: clearDisabled,
			onSelect: onClear
		}
	]);
</script>

<div class="tools">
	{#if save}
		<IconButton
			icon="save"
			label={save.saved ? t('common.saved') : t('common.save')}
			disabled={!save.ready || save.saved || save.busy}
			onclick={save.onSave}
			data-testid="builder-save"
		/>
	{/if}
	{@render children?.()}
	<Menu label={t('common.fileMenu')} {items} triggerAttrs={{ 'data-testid': 'builder-more' }} />
</div>

{#if !onDownload && json !== undefined}
	<JsonDialog bind:open={jsonOpen} title={jsonTitle} {json} {fileName} {downloadLabel} />
{/if}

<style>
	.tools {
		display: flex;
		align-items: center;
		gap: inherit;
	}
</style>
