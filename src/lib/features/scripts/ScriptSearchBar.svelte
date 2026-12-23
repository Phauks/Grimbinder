<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { libraryConnectors } from './library-connectors.svelte.ts';
	import NewConnectorDialog from './NewConnectorDialog.svelte';
	import {
		GROUPED_SOURCES,
		groupSources,
		keepSources,
		orderSources,
		type PageSource,
		type SourceGroup
	} from './search-sources.ts';

	/**
	 * Search's search box (`part="search"`, the page's toolbar) or its sources (`part="source"`,
	 * at the end of the page's title row). The sources are a menu (Trevor, 2026-10-18): All
	 * Sources, then each group behind its caret, every source on or off. Connectors from the
	 * Library are a group of their own (Trevor, 2026-12-18), with a way to find more and to make
	 * one.
	 */
	interface Props {
		part: 'search' | 'source';
		term?: string;
		sources: PageSource[];
		/** The search box's hint, when Search lists more than scripts. */
		placeholder?: string;
		/** The sources while Search lists no scripts: there, but unusable. */
		disabled?: boolean;
		/** Shows the Workshop's connectors. */
		onfindconnectors?: () => void;
	}

	let {
		part,
		term = $bindable(''),
		sources = $bindable(),
		placeholder,
		disabled = false,
		onfindconnectors
	}: Props = $props();

	const GROUPS: readonly SourceGroup[] = ['engines', 'collections'];

	let open = $state(false);
	let making = $state(false);
	const connectors = $derived(libraryConnectors.list);
	const connectorItems = $derived(connectors.map((c) => c.item));
	const connectorsOn = $derived(libraryConnectors.on);
	const connectorsLabel = $derived(t('scripts.sources.group.connectors'));
	let trigger = $state<HTMLButtonElement>();

	const allOn = $derived(
		GROUPED_SOURCES.every((s) => sources.includes(s)) && connectors.every((c) => c.on)
	);
	const onCount = $derived(sources.length + connectorsOn.length);
	const summary = $derived(
		allOn
			? t('scripts.sources.all')
			: onCount === 0
				? t('common.none')
				: onCount === 1
					? sources.length === 1
						? t(`scripts.picker.source.${sources[0]}`)
						: connectorsOn[0].file.name
					: t('scripts.sources.count', { count: onCount })
	);

	function set(changed: readonly PageSource[], on: boolean) {
		const next = on
			? orderSources([...sources, ...changed])
			: sources.filter((s) => !changed.includes(s));
		sources = next;
		keepSources(next);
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
					set(GROUPED_SOURCES, on);
					libraryConnectors.setOn(connectorItems, on);
				}}
			/>
			{#each GROUPS as group (group)}
				{@const members = groupSources(group)}
				{@const label = t(`scripts.sources.group.${group}`)}
				<Collapsible title={label} level={3} startClosed>
					{#snippet aside()}
						<Toggle
							{label}
							hideLabel
							checked={members.every((s) => sources.includes(s))}
							onChange={(on) => set(members, on)}
						/>
					{/snippet}
					<div class="members">
						{#each members as member (member)}
							<Toggle
								label={t(`scripts.picker.source.${member}`)}
								checked={sources.includes(member)}
								onChange={(on) => set([member], on)}
							/>
						{/each}
					</div>
				</Collapsible>
			{/each}
			<Collapsible title={connectorsLabel} level={3} startClosed>
				{#snippet aside()}
					<Toggle
						label={connectorsLabel}
						hideLabel
						checked={connectors.length > 0 && connectors.every((c) => c.on)}
						disabled={connectors.length === 0}
						onChange={(on) => libraryConnectors.setOn(connectorItems, on)}
					/>
				{/snippet}
				<div class="members" data-testid="search-connectors">
					{#each connectors as connector (connector.item)}
						<Toggle
							label={connector.file.name}
							checked={connector.on}
							onChange={(on) => libraryConnectors.setOn([connector.item], on)}
						/>
					{:else}
						<NoneState icon="connector" text={t('none.connectors')} />
					{/each}
				</div>
			</Collapsible>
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
	/* A group's sources sit under its title. */
	.members {
		display: grid;
		padding-inline-start: var(--space-4);
	}
</style>
