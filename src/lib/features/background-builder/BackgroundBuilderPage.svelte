<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		MAX_BACKGROUND_NAME,
		type BackgroundFile
	} from '#lib/core/backgrounds/background-file.ts';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { useBackground } from '#lib/features/board/use-background.ts';
	import { backgroundKey } from '#lib/features/library/library-items.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BoardSample from './BoardSample.svelte';
	import { backgroundDraft as draft } from './draft.svelte.ts';
	import { LayerList } from './layer-list.svelte.ts';
	import LayerMenu from './LayerMenu.svelte';
	import LayerRows from './LayerRows.svelte';
	import LayerSettings from './LayerSettings.svelte';
	import ShaderSettings from './ShaderSettings.svelte';
	import type { ShaderSource } from '#lib/core/backgrounds/shader-layer.ts';

	/**
	 * Makes a board background out of layers (M201; Trevor, 2026-12-25: "I want ppl to have the
	 * tools to have truly custom backgrounds and graphics"): the layers, the background on a
	 * board, and the chosen layer's settings, side by side on a computer. On a phone or tablet
	 * the board stays on top, and a layer's settings open in a sheet under it.
	 */
	const { list } = draft;
	const sided = new MediaQuery('min-width: 75rem', true);
	let loaded = $state(false);
	let seats = $state(true);
	let settingsOpen = $state(false);
	let openOpen = $state(false);
	let clearOpen = $state(false);
	let publishing = $state.raw<BackgroundFile>();
	let publishOpen = $state(false);
	let replacing = $state.raw<BackgroundFile>();
	let replaceOpen = $state(false);

	const chosen = $derived(list.chosen?.layer);
	const saved = $derived(libraryBackgrounds.list.filter((b) => b.scene.kind === 'layers'));

	onMount(() => {
		void draft.load().then(() => {
			loaded = true;
			openFromHash();
		});
	});
	$effect(() => {
		if (loaded) draft.keep();
	});

	/** `/background-builder#edit=<id>` opens that Library background (the hash stays on the device). */
	function openFromHash() {
		const id = new URLSearchParams(location.hash.slice(1)).get('edit');
		if (!id) return;
		history.replaceState(history.state, '', location.pathname);
		const file = libraryBackgrounds.get(id);
		if (file && id !== draft.editing) choose(file);
	}

	function choose(file: BackgroundFile) {
		openOpen = false;
		if (draft.untouched || draft.isSaved) draft.open(file);
		else {
			replacing = file;
			replaceOpen = true;
		}
	}

	/** Saves what is here if the Library doesn't have it yet, then does `next` with it. */
	async function withSaved(next: (file: BackgroundFile) => void, asNew = false) {
		try {
			const kept = draft.isSaved && !asNew ? libraryBackgrounds.get(draft.editing!) : undefined;
			next(kept ?? (await draft.save(asNew)));
		} catch {
			// Storage full or blocked: what was made stays here.
			toast(t('background-builder.notSaved'));
		}
	}
	const told = ({ name }: BackgroundFile) => toast(t('background-builder.saved', { name }));
</script>

<svelte:window onhashchange={openFromHash} onpagehide={() => void draft.keepNow()} />

{#snippet shaderEditor(shader: ShaderSource)}
	{#if chosen}<ShaderSettings {list} layer={chosen} {shader} />{/if}
{/snippet}

{#snippet layers()}
	<div class="part">
		<TextField
			label={t('background-builder.name')}
			maxlength={MAX_BACKGROUND_NAME}
			bind:value={draft.name}
		/>
		<div>
			<LayerRows {list} onopen={() => (settingsOpen = !sided.current)} />
		</div>
	</div>
{/snippet}

{#snippet sample()}
	<div class="stage">
		<BoardSample layers={list.shown} {seats} />
		<div class="seats">
			<Toggle
				label={t('background-builder.seats')}
				checked={seats}
				onChange={(on) => (seats = on)}
			/>
		</div>
	</div>
{/snippet}

<Page full fill>
	{#snippet actions()}
		<BuilderTools
			save={{
				ready: draft.ready,
				saved: draft.isSaved,
				editing: draft.isEditing,
				onSave: () => void withSaved(told),
				onSaveNew: () => void withSaved(told, true)
			}}
			openLabel={t('background-builder.open')}
			openDisabled={saved.length === 0}
			onOpen={() => (openOpen = true)}
			downloadLabel={t('background-builder.download')}
			downloadDisabled={!draft.ready}
			onDownload={() =>
				void withSaved((file) =>
					downloadFile(fileNameFor(file.name, file.id), JSON.stringify(file, null, '\t'))
				)}
			clearLabel={t('background-builder.new')}
			clearDisabled={draft.untouched}
			onClear={() => (draft.isSaved ? draft.clear() : (clearOpen = true))}
			more={[
				{
					value: 'use',
					label: t('workshop.useOnBoard'),
					icon: 'boardSettings',
					disabled: !draft.ready,
					onSelect: () => void withSaved((file) => void useBackground(file))
				}
			]}
		>
			<IconButton
				icon="publish"
				label={t('workshop.publish.button')}
				short={t('workshop.publish.confirm')}
				disabled={!draft.ready}
				onclick={() =>
					void withSaved((file) => {
						publishing = file;
						publishOpen = true;
					})}
			/>
		</BuilderTools>
	{/snippet}

	{#if sided.current}
		<Columns
			template="calc(18 * var(--u)) minmax(0, 1fr) calc(24 * var(--u))"
			joined
			mainCard
			start={layers}
			endLabel={t('background-builder.layerSettings')}
		>
			{@render sample()}
			{#snippet end()}
				{#if chosen}
					<div class="part">
						<LayerSettings {list} layer={chosen} headed {shaderEditor} />
					</div>
				{/if}
			{/snippet}
		</Columns>
	{:else}
		<div class="stacked">
			{@render sample()}
			<div class="under" {@attach moreGlow}>{@render layers()}</div>
		</div>
	{/if}
</Page>

{#if !sided.current && chosen}
	<BottomSheet bind:open={settingsOpen} title={LayerList.nameOf(chosen)} height="52dvh" behindShown>
		{#snippet actions()}<LayerMenu {list} ondelete={() => (settingsOpen = false)} />{/snippet}
		<LayerSettings {list} layer={chosen} {shaderEditor} />
	</BottomSheet>
{/if}

<OpenSavedDialog
	bind:open={openOpen}
	title={t('background-builder.openTitle')}
	items={saved}
	key={(file) => file.id}
	onChoose={choose}
	testid="saved-backgrounds"
>
	{#snippet row(file)}{file.name}{/snippet}
</OpenSavedDialog>

<ConfirmDialog
	bind:open={replaceOpen}
	title={t('background-builder.replaceTitle', { name: replacing?.name ?? '' })}
	danger
	onConfirm={() => replacing && draft.open(replacing)}
>
	<p>{t('background-builder.replaceBody')}</p>
</ConfirmDialog>

<ConfirmDialog
	bind:open={clearOpen}
	title={t('background-builder.clearTitle')}
	danger
	onConfirm={() => draft.clear()}
>
	<p>{t('background-builder.replaceBody')}</p>
</ConfirmDialog>

{#if publishing && publishOpen}
	<LazyDialog
		load={() => import('#lib/features/workshop/PublishDialog.svelte')}
		bind:open={publishOpen}
		kind="background"
		itemKey={backgroundKey(publishing.id)}
		file={publishing}
		name={publishing.name}
	/>
{/if}

<style>
	.part {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-4);
		padding: var(--space-3) var(--space-3) var(--space-5);
	}
	.stage {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		flex: 1;
		min-height: 0;
	}
	.seats {
		display: flex;
		justify-content: flex-end;
		padding: var(--space-1) var(--space-3);
		border-top: var(--card-border);
	}
	/* The board on top at every scroll; what is under it scrolls on its own. */
	.stacked {
		display: grid;
		grid-template-rows: 42dvh minmax(0, 1fr);
		min-height: 0;
	}
	.under {
		min-height: 0;
		overflow-y: auto;
		border-top: var(--card-border);
	}
</style>
