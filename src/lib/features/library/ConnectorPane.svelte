<script lang="ts">
	import {
		libraryConnectors,
		type LibraryConnector
	} from '#lib/features/scripts/library-connectors.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { connectorSite } from './connector-items.ts';
	import FilePane from './FilePane.svelte';
	import { connectorKey } from './library-items.ts';

	/**
	 * A connector in the Library's pane (Trevor, 2026-12-18): the site it reads, whether Search
	 * lists its scripts (the same switch as Search's Sources), and Publish to the Workshop and
	 * Delete. No Download: its list is read through its Workshop item, so a file adds nothing.
	 */
	interface Props {
		open?: boolean;
		connector: LibraryConnector;
		inline: boolean;
	}

	let { open = $bindable(false), connector, inline }: Props = $props();
	const file = $derived(connector.file);
</script>

<FilePane
	bind:open
	{inline}
	{file}
	itemKey={connectorKey(connector.item)}
	testid="library-connector"
	authorLabel={t('library.author')}
	publish={{ kind: 'connector', file }}
	remove={{
		label: t('library.deleteNamed', { name: file.name }),
		confirm: t('library.deleteItemConfirm', { name: file.name }),
		body: t('library.deleteConnectorBody'),
		onConfirm: () => libraryConnectors.remove(connector.item)
	}}
>
	{#snippet facts()}
		<dt>{t('library.connectorSite')}</dt>
		<dd>{connectorSite(connector)}</dd>
	{/snippet}
	{#snippet controls()}
		<Toggle
			label={t('library.connectorOn')}
			checked={connector.on}
			onChange={(on) => libraryConnectors.setOn([connector.item], on)}
		/>
	{/snippet}
</FilePane>
