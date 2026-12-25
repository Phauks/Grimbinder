<script lang="ts">
	import { MAX_BUNDLE_ITEMS } from '#lib/core/workshop/bundle-file.ts';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import NameDialog from '#lib/features/library/NameDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import ItemNoteDialog from './ItemNoteDialog.svelte';
	import { bundles } from './bundles.svelte.ts';

	/**
	 * Adds a Workshop item to the user's own collections, or takes it out (Trevor, 2026-12-18):
	 * one switch each, and New collection, which starts with this item. They stay private until
	 * published from the Library. Once it's in one, the pencil writes a note on it there
	 * (2026-12-25).
	 */
	interface Props {
		open: boolean;
		item: WorkshopItem;
	}
	let { open = $bindable(), item }: Props = $props();

	let writing = $state(false);
	let writingIn = $state('');
	let naming = $state(false);
	const entry = $derived({ id: item.id, kind: item.kind, name: item.name });
</script>

<Dialog bind:open title={t('workshop.collectTitle', { name: item.name })}>
	<div class="collections" data-testid="workshop-collections">
		{#each bundles.own as bundle (bundle.id)}
			{@const holds = bundle.items.some((other) => other.id === item.id)}
			{@const full = !holds && bundle.items.length >= MAX_BUNDLE_ITEMS}
			<div class="one">
				<Toggle
					label={bundle.name}
					description={full
						? t('workshop.collectFull', { count: MAX_BUNDLE_ITEMS })
						: t('workshop.itemCount', { count: bundle.items.length })}
					checked={holds}
					disabled={full}
					onChange={() => bundles.toggle(bundle.id, entry)}
				/>
				<IconButton
					icon="notes"
					label={t('workshop.note.in', { name: bundle.name })}
					disabled={!holds}
					onclick={() => {
						writingIn = bundle.id;
						writing = true;
					}}
				/>
			</div>
		{:else}
			<NoneState icon="bundle" text={t('none.items')} />
		{/each}
		<p class="note">{t('workshop.collectNote')}</p>
		<Button icon="add" onclick={() => (naming = true)}>{t('library.newCollection')}</Button>
	</div>
</Dialog>

<ItemNoteDialog bind:open={writing} bundle={writingIn} on={{ key: item.id, name: item.name }} />

<NameDialog
	bind:open={naming}
	title={t('library.newCollection')}
	blankName={timestampName}
	onsave={(name) => bundles.create(name, entry)}
/>

<style>
	.collections {
		display: grid;
		gap: var(--space-3);
	}
	.one {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--space-2);
	}
	.note {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
