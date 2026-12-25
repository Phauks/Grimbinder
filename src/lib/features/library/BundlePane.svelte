<script lang="ts">
	import { resolve } from '$app/paths';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import { MAX_BUNDLE_NAME } from '#lib/core/workshop/bundle-file.ts';
	import { forgetLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
	import { linkedLine, linkedScripts, linkedSite } from '#lib/features/scripts/linked-scripts.ts';
	import ItemNote from '#lib/features/workshop/ItemNote.svelte';
	import ItemNoteDialog from '#lib/features/workshop/ItemNoteDialog.svelte';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { bundles, type Bundle } from '#lib/features/workshop/bundles.svelte.ts';
	import { libraryVersion } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { kindIcon } from '#lib/features/workshop/workshop-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadJson, fileNameFor } from '#lib/ui/download.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { bundleFile, bundleJson, heldCount } from './bundle-items.ts';
	import { entry, languagesEntry, type ItemActions } from './item-actions.ts';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
	import NameDialog from './NameDialog.svelte';
	import { bundleKey } from './library-items.ts';
	import { removeBundle } from './remove-item.ts';

	/**
	 * A collection of Workshop items in the Library's pane (Trevor, 2026-12-18): what it holds,
	 * each a link to its page. The user's own can be renamed, published and have items taken out;
	 * one they subscribed to is its author's, so only its updates can be stopped here.
	 */
	interface Props {
		open?: boolean;
		bundle: Bundle;
		inline: boolean;
	}
	let { open = $bindable(false), bundle, inline }: Props = $props();

	const own = $derived(bundle.item === undefined);
	const scripts = $derived.by(() => {
		const { item } = bundle;
		const version = item === undefined ? undefined : libraryVersion(item);
		return linkedScripts(
			bundle,
			item === undefined || version === undefined ? undefined : { item, version }
		);
	});
	let opened = $state.raw<(typeof scripts)[number]>();
	let opening = $state(false);
	let writingOn = $state.raw<{ key: string; name: string }>();
	let writing = $state(false);
	let renaming = $state(false);
	let publishing = $state(false);
	let deleting = $state(false);
	const actions = $derived<ItemActions>({
		more: [
			entry('rename', () => (renaming = true), !own),
			entry('download', () =>
				downloadJson(fileNameFor(bundle.name, bundle.id), bundleJson(bundle))
			),
			entry('publish', () => (publishing = true), !own || heldCount(bundle) === 0),
			languagesEntry(bundleKey(bundle.id), !own || heldCount(bundle) === 0),
			entry('delete', () => (deleting = true))
		]
	});

	function remove() {
		forgetLanguages(bundleKey(bundle.id));
		removeBundle(bundle);
		open = false;
	}
</script>

{#snippet noteOn(key: string)}
	{@const note = bundles.note(bundle.id, key)}
	{#if note}<ItemNote {note} />{/if}
{/snippet}

{#snippet writeNote(key: string, name: string)}
	<IconButton
		icon="notes"
		label={t('workshop.note.title', { name })}
		disabled={!own}
		onclick={() => {
			writingOn = { key, name };
			writing = true;
		}}
	/>
{/snippet}

<ItemPane bind:open title={bundle.name} {inline} {actions}>
	<div class="bundle" data-testid="library-bundle">
		<dl><LabelRows itemKey={bundleKey(bundle.id)} /></dl>
		<ul>
			{#each scripts as script (script.link)}
				<ItemRow
					icon={kindIcon('script')}
					name={script.name}
					line={linkedLine(script)}
					onclick={() => {
						opened = script;
						opening = true;
					}}
				>
					{#snippet state()}<Icon name="openInNewTab" />{linkedSite(script.link)}{/snippet}
					{#snippet below()}{@render noteOn(script.link)}{/snippet}
					{#snippet end()}
						{@render writeNote(script.link, script.name)}
						<IconButton
							icon="close"
							label={t('library.removeFromBundle', { name: script.name })}
							disabled={!own}
							onclick={() => bundles.removeScript(bundle.id, script.link)}
						/>
					{/snippet}
				</ItemRow>
			{/each}
			{#each bundle.items as item (item.id)}
				{@const have = libraryVersion(item.id) !== undefined}
				<ItemRow
					icon={kindIcon(item.kind)}
					name={item.name}
					line={t(`workshop.kind.${item.kind}`)}
					href={resolve('/workshop/[id]', { id: item.id })}
					{have}
				>
					{#snippet state()}
						<Icon name={have ? 'check' : 'download'} />
						{have ? t('workshop.inLibrary') : t('workshop.notYet')}
					{/snippet}
					{#snippet below()}{@render noteOn(item.id)}{/snippet}
					{#snippet end()}
						{@render writeNote(item.id, item.name)}
						<IconButton
							icon="close"
							label={t('library.removeFromBundle', { name: item.name })}
							disabled={!own}
							onclick={() => bundles.toggle(bundle.id, item)}
						/>
					{/snippet}
				</ItemRow>
			{:else}
				{#if scripts.length === 0}<NoneState as="li" icon="bundle" text={t('none.items')} />{/if}
			{/each}
		</ul>
	</div>
</ItemPane>

{#if opened}
	<LazyDialog
		load={() => import('#lib/features/scripts/LinkedScriptDialog.svelte')}
		bind:open={opening}
		script={opened}
	/>
{/if}

{#if writingOn}<ItemNoteDialog bind:open={writing} bundle={bundle.id} on={writingOn} />{/if}

{#if publishing}
	<PublishDialog
		bind:open={publishing}
		kind="bundle"
		itemKey={bundleKey(bundle.id)}
		file={bundleFile(bundle)}
		name={bundle.name}
		needs={bundle.items.map((item) => item.id)}
	/>
{/if}

<NameDialog
	bind:open={renaming}
	title={t('library.renameTitle')}
	initial={bundle.name}
	maxlength={MAX_BUNDLE_NAME}
	blankName={timestampName}
	onsave={(name) => bundles.rename(bundle.id, name)}
/>

<ConfirmDialog
	bind:open={deleting}
	title={t('library.deleteCollectionConfirm')}
	danger
	onConfirm={remove}
>
	<p>{t('library.deleteBundleBody', { name: bundle.name })}</p>
</ConfirmDialog>

<style>
	.bundle {
		display: grid;
		gap: var(--space-4);
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
