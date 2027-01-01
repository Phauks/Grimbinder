<script lang="ts" generics="F extends { id: string; name: string }, C">
	import { onMount, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { FileDraft } from './file-draft.svelte.ts';

	/**
	 * A builder whose work is layers (the Background builder, M201; the Laurel builder, M245): the
	 * layers, how they look together, and the chosen layer's settings, side by side on a computer.
	 * On a phone or tablet the picture stays on top, and a layer's settings open in a sheet under it.
	 */
	interface Props {
		draft: FileDraft<F, C>;
		/** The Library's files this builder opens. */
		saved: readonly F[];
		words: {
			open: string;
			openTitle: string;
			download: string;
			new: string;
			clearTitle: string;
			notSaved: string;
		};
		/** Its Workshop kind, and a file's key in the Library. */
		kind: WorkshopKind;
		itemKey: (id: string) => string;
		/** The file as Download saves and Publish sends it. */
		written?: (file: F) => unknown;
		/** What a finished one is for: on the board, as your laurel. */
		use: { label: string; icon: IconSlot; run: (file: F) => void };
		/** The layers; `open` shows the chosen one's settings where they aren't beside. */
		rows: Snippet<[open: () => void]>;
		sample: Snippet;
		/** Under the sample, at its end. */
		foot: Snippet;
		/** The chosen layer's name, settings (under their own heading when `headed`) and menu. */
		chosen: string | undefined;
		settings: Snippet<[headed: boolean]>;
		menu: Snippet<[done: () => void]>;
		testid: string;
	}
	let {
		draft,
		saved,
		words,
		kind,
		itemKey,
		written = (file) => file,
		use,
		rows,
		sample,
		foot,
		chosen,
		settings,
		menu,
		testid
	}: Props = $props();

	const sided = new MediaQuery('min-width: 75rem', true);
	let loaded = $state(false);
	let settingsOpen = $state(false);
	let openOpen = $state(false);
	let clearOpen = $state(false);
	let publishing = $state.raw<F>();
	let publishOpen = $state(false);
	let replacing = $state.raw<F>();
	let replaceOpen = $state(false);

	onMount(() => {
		void draft.load().then(() => {
			loaded = true;
			openFromHash();
		});
	});
	$effect(() => {
		if (loaded) draft.keep();
	});

	/** `#edit=<id>` opens that Library file (the hash stays on the device). */
	function openFromHash() {
		const id = new URLSearchParams(location.hash.slice(1)).get('edit');
		if (!id) return;
		history.replaceState(history.state, '', location.pathname);
		const file = saved.find((each) => each.id === id);
		if (file && id !== draft.editing) choose(file);
	}

	function choose(file: F) {
		openOpen = false;
		if (draft.untouched || draft.isSaved) draft.open(file);
		else {
			replacing = file;
			replaceOpen = true;
		}
	}

	/** Saves what is here if the Library doesn't have it yet, then does `next` with it. */
	async function withSaved(next: (file: F) => void, asNew = false) {
		try {
			next(await draft.saved(asNew));
		} catch {
			// Storage full or blocked: what was made stays here.
			toast(words.notSaved);
		}
	}
	const told = ({ name }: F) => toast(t('layers.saved', { name }));
</script>

<svelte:window onhashchange={openFromHash} onpagehide={() => void draft.keepNow()} />

{#snippet layers()}
	<div class="part">
		<TextField label={t('layers.fileName')} maxlength={draft.maxName} bind:value={draft.name} />
		<div>{@render rows(() => (settingsOpen = !sided.current))}</div>
	</div>
{/snippet}

{#snippet stage()}
	<div class="stage">
		{@render sample()}
		<div class="foot">{@render foot()}</div>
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
			openLabel={words.open}
			openDisabled={saved.length === 0}
			onOpen={() => (openOpen = true)}
			downloadLabel={words.download}
			downloadDisabled={!draft.ready}
			onDownload={() =>
				void withSaved((file) =>
					downloadFile(fileNameFor(file.name, file.id), JSON.stringify(written(file), null, '\t'))
				)}
			clearLabel={words.new}
			clearDisabled={draft.untouched}
			onClear={() => (draft.isSaved ? draft.clear() : (clearOpen = true))}
			more={[
				{
					value: 'use',
					label: use.label,
					icon: use.icon,
					disabled: !draft.ready,
					onSelect: () => void withSaved(use.run)
				}
			]}
			own={{
				value: 'publish',
				icon: 'publish',
				label: t('workshop.publish.button'),
				short: t('workshop.publish.confirm'),
				disabled: !draft.ready,
				onSelect: () =>
					void withSaved((file) => {
						publishing = file;
						publishOpen = true;
					})
			}}
		/>
	{/snippet}

	{#if sided.current}
		<Columns
			template="calc(18 * var(--u)) minmax(0, 1fr) calc(24 * var(--u))"
			joined
			mainCard
			start={layers}
			endLabel={t('layers.settings')}
		>
			{@render stage()}
			{#snippet end()}
				{#if chosen !== undefined}<div class="part">{@render settings(true)}</div>{/if}
			{/snippet}
		</Columns>
	{:else}
		<div class="stacked">
			{@render stage()}
			<div class="under" {@attach moreGlow}>{@render layers()}</div>
		</div>
	{/if}
</Page>

{#if !sided.current && chosen !== undefined}
	<BottomSheet bind:open={settingsOpen} title={chosen} height="52dvh" behindShown>
		{#snippet actions()}{@render menu(() => (settingsOpen = false))}{/snippet}
		{@render settings(false)}
	</BottomSheet>
{/if}

<OpenSavedDialog
	bind:open={openOpen}
	title={words.openTitle}
	items={saved}
	key={(file) => file.id}
	onChoose={choose}
	{testid}
>
	{#snippet row(file)}{file.name}{/snippet}
</OpenSavedDialog>

<ConfirmDialog
	bind:open={replaceOpen}
	title={t('layers.replaceTitle', { name: replacing?.name ?? '' })}
	danger
	onConfirm={() => replacing && draft.open(replacing)}
>
	<p>{t('layers.replaceBody')}</p>
</ConfirmDialog>

<ConfirmDialog
	bind:open={clearOpen}
	title={words.clearTitle}
	danger
	onConfirm={() => draft.clear()}
>
	<p>{t('layers.replaceBody')}</p>
</ConfirmDialog>

{#if publishing && publishOpen}
	<LazyDialog
		load={() => import('#lib/features/workshop/PublishDialog.svelte')}
		bind:open={publishOpen}
		{kind}
		itemKey={itemKey(publishing.id)}
		file={written(publishing)}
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
	.foot {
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
