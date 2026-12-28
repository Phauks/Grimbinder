<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { libraryConnectors, type LibraryConnector } from './library-connectors.svelte.ts';
	import NewConnectorDialog from './NewConnectorDialog.svelte';
	import { keepWorkshop } from './search-sources.ts';

	/**
	 * Search's search box (`part="search"`, the page's toolbar) or its sources (`part="source"`,
	 * at the end of the page's title row). The sources are a menu (Trevor, 2026-10-18): All
	 * sources, the Workshop and each connector in the Library, every one on or off, then a way to
	 * find more connectors and to make one.
	 */
	interface Props {
		part: 'search' | 'source';
		term?: string;
		/** Whether the Workshop's scripts are searched. */
		workshop: boolean;
		/** The search box's hint, when Search lists more than scripts. */
		placeholder?: string;
		/** The sources while Search lists no scripts: there, but unusable. */
		disabled?: boolean;
		/** Shows the Workshop's connectors. */
		onfindconnectors?: () => void;
		/** The one connector searched for now, whatever is kept on (Search its scripts). */
		only?: LibraryConnector;
		/** A source was switched, so `only` no longer holds. */
		onleaveonly?: () => void;
	}

	let {
		part,
		term = $bindable(''),
		workshop = $bindable(),
		placeholder,
		disabled = false,
		onfindconnectors,
		only,
		onleaveonly
	}: Props = $props();

	let open = $state(false);
	let making = $state(false);
	const connectors = $derived(libraryConnectors.list);
	const connectorItems = $derived(connectors.map((c) => c.item));
	const connectorsOn = $derived(only ? [only] : libraryConnectors.on);
	const workshopOn = $derived(workshop && !only);
	const isOn = (c: LibraryConnector) => (only ? c.item === only.item : c.on);
	let trigger = $state<HTMLButtonElement>();

	const allOn = $derived(workshopOn && connectors.every(isOn));
	const names = $derived([
		...(workshopOn ? [t('scripts.sources.workshop')] : []),
		...connectorsOn.map((c) => c.file.name)
	]);
	const summary = $derived(
		allOn
			? t('scripts.sources.all')
			: names.length === 0
				? t('common.none')
				: names.length === 1
					? names[0]
					: t('scripts.sources.count', { count: names.length })
	);

	function setWorkshop(on: boolean) {
		workshop = on;
		keepWorkshop(on);
	}

	/** Switching a source starts from what the menu shows, which is then what is kept. */
	function switching() {
		if (!only) return;
		const { item } = only;
		setWorkshop(false);
		libraryConnectors.setOn(connectorItems, false);
		libraryConnectors.setOn([item], true);
		onleaveonly?.();
	}
</script>

{#if part === 'search'}
	<div class="search">
		<SearchField
			bind:value={term}
			label={t('scripts.picker.search')}
			placeholder={placeholder ?? t('scripts.picker.searchPlaceholder')}
		/>
	</div>
{:else}
	<div class="source">
		<button
			bind:this={trigger}
			type="button"
			class="trigger"
			aria-haspopup="dialog"
			aria-expanded={open}
			{disabled}
			aria-label="{t('scripts.sources.label')}: {summary}"
			onclick={() => (open = !open)}
		>
			<span class="summary">{summary}</span>
			<Icon name="expand" />
		</button>
	</div>
	<Popover bind:open anchor={trigger} title={t('scripts.sources.label')}>
		<div class="menu" data-testid="search-sources">
			<Toggle
				label={t('scripts.sources.all')}
				checked={allOn}
				onChange={(on) => {
					switching();
					setWorkshop(on);
					libraryConnectors.setOn(connectorItems, on);
				}}
			/>
			<div class="members" data-testid="search-connectors">
				<Toggle
					label={t('scripts.sources.workshop')}
					checked={workshopOn}
					onChange={(on) => {
						switching();
						setWorkshop(on);
					}}
				/>
				{#each connectors as connector (connector.item)}
					<Toggle
						label={connector.file.name}
						checked={isOn(connector)}
						onChange={(on) => {
							switching();
							libraryConnectors.setOn([connector.item], on);
						}}
					/>
				{/each}
			</div>
			<div class="connector-actions">
				<Button
					variant="quiet"
					icon="connector"
					onclick={() => {
						open = false;
						onfindconnectors?.();
					}}
				>
					{t('scripts.connectors.find')}
				</Button>
				<Button
					variant="quiet"
					icon="add"
					onclick={() => {
						open = false;
						making = true;
					}}
				>
					{t('scripts.connectors.new')}
				</Button>
			</div>
		</div>
	</Popover>
	{#if making}
		<NewConnectorDialog bind:open={making} />
	{/if}
{/if}

<style>
	.search {
		flex: 1 1 100%;
		display: grid;
		gap: var(--space-1);
	}
	/* Room for the longest source name, never wider than the row. */
	.source {
		width: 17rem;
		max-width: 100%;
	}
	.trigger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-2) var(--space-1) var(--space-3);
		border: var(--control-border);
		border-radius: var(--card-radius);
		background: var(--choice-background);
		color: var(--choice-color);
		font: inherit;
		font-family: var(--font-control);
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}
	.trigger:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.trigger[aria-expanded='true'] {
		border-color: var(--choice-selected-border);
	}
	.trigger:focus-visible {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	.summary {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.menu {
		display: grid;
		gap: var(--space-1);
	}
	.connector-actions {
		display: grid;
		gap: var(--space-1);
		padding-block-start: var(--space-2);
	}
	/* Each source sits under All sources. */
	.members {
		display: grid;
		padding-inline-start: var(--space-4);
	}
</style>
