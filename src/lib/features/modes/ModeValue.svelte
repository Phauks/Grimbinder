<script lang="ts">
	import { namesItsHost, outsideLink } from '#lib/core/text/outside-link.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Self from './ModeValue.svelte';
	import {
		CHARACTER_FIELDS,
		SEQUENCE_FIELDS,
		fieldLabel,
		modeLabel,
		valueLabel
	} from './labels.ts';

	/**
	 * One value of a mode file, shown as it is: characters as badges, links as links, kinds
	 * and values by their labels, objects as nested lists. Unknown fields still show, under
	 * their own names, so any mode someone writes can be inspected.
	 */
	interface Props {
		field: string;
		value: unknown;
		/** The part or field it sits in, whose own words it may have. */
		parent?: string;
	}

	let { field, value, parent = '' }: Props = $props();

	const isLink = (v: unknown): v is { title: string; url: string } =>
		typeof v === 'object' &&
		v !== null &&
		typeof (v as { url?: unknown }).url === 'string' &&
		typeof (v as { title?: unknown }).title === 'string';
	const isRecord = (v: unknown): v is Record<string, unknown> =>
		typeof v === 'object' && v !== null && !Array.isArray(v);
	/** A part's fields, its Storyteller instructions first: they say what the rest means for the game. */
	const fields = (record: Record<string, unknown>) =>
		Object.entries(record).sort(
			([a], [b]) => Number(b === 'instructions') - Number(a === 'instructions')
		);
</script>

<!-- A link from a file someone shared: https only, its site shown after its words, so the
	words can't hide where it goes (Workshop security review W7, 2026-12-18). -->
{#snippet outside(title: string, url: string)}
	{@const link = outsideLink(url)}
	{#if link}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site's page -->
		<a href={link.href} target="_blank" rel="noopener noreferrer"
			>{title}{#if !namesItsHost(title, link)}<span class="host" data-testid="link-host"
					>{` · ${link.host}`}</span
				>{/if}</a
		>{:else}{title}{/if}
{/snippet}

{#if field === 'cite' && typeof value === 'string'}
	{@render outside(t('modes.rules'), value)}
{:else if field === 'inBag' && typeof value === 'number'}
	<!-- "Up to" a number: Stowed Away is 0 to 2 Travellers in the bag (Trevor, 2026-10-19). -->
	0–{value}
{:else if field === 'text' && Array.isArray(value) && value.every((v) => typeof v === 'string')}
	<!-- A rule's own text, quoted: its sentences run on, never labelled or comma-joined. -->
	{value.join(' ')}
{:else if Array.isArray(value) && value.length === 0}
	<NoneState inline />
{:else if CHARACTER_FIELDS.has(field) && Array.isArray(value)}
	<span class="badges">
		{#each value as id (id)}<CharacterPiece template="badge" characterId={String(id)} />{/each}
	</span>
{:else if Array.isArray(value) && value.every((v) => typeof v === 'number')}
	{value.join(SEQUENCE_FIELDS.has(field) ? ' → ' : ', ')}
{:else if Array.isArray(value) && value.every((v) => typeof v === 'string')}
	{value.map((v) => modeLabel('value', v)).join(', ')}
{:else if isLink(value)}
	{@render outside(value.title, value.url)}
{:else if Array.isArray(value)}
	<!-- Several entries of one field: numbered, each set apart. -->
	<ol class="items" class:single={value.length === 1} role="list">
		{#each value as item, i (i)}<li><Self {field} value={item} /></li>{/each}
	</ol>
{:else if isRecord(value)}
	{#if field === 'onlyFor' || ('characterId' in value && 'type' in value)}
		<CharacterPiece template="badge" characterId={String(value.characterId)} />
		{modeLabel('value', String(value.type))}
	{:else}
		<!-- One row per field, so a label and its value read together, as a table (Trevor,
			2026-10-18: rows were hard to parse); a field inside a field is a table in its cell. -->
		<table class="facts">
			<tbody>
				{#each fields(value) as [key, inner] (key)}
					<tr data-field={key}>
						<th scope="row">{fieldLabel(field, key)}</th>
						<td>
							{#if key === 'kind' && typeof inner === 'string'}
								{modeLabel('kind', inner)}
							{:else}
								<Self field={key} value={inner} parent={field} />
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
{:else if typeof value === 'boolean'}
	{value ? t('modes.yes') : t('modes.no')}
{:else if typeof value === 'string'}
	{valueLabel(parent, field, value)}
{:else}
	{String(value)}
{/if}

<style>
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		text-align: start;
		vertical-align: top;
	}
	/* Labels break only between words; values may break anywhere (long links). */
	td {
		overflow-wrap: anywhere;
	}
	th {
		overflow-wrap: break-word;
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
	}
	.facts th {
		width: 40%;
	}
	/* A table inside a cell sizes its labels to their words. */
	/* The inner table is another instance of this component, so its class is global here. */
	td :global(.facts th) {
		width: auto;
	}
	ol {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.items {
		counter-reset: item;
	}
	.items > li {
		counter-increment: item;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2);
	}
	.items > li + li {
		padding-top: var(--space-1);
		border-top: 1px dashed var(--border);
	}
	.items.single > li {
		grid-template-columns: minmax(0, 1fr);
	}
	.items.single > li::before {
		content: none;
	}
	.items > li::before {
		content: counter(item) '.';
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	/* The site a link goes to, after its words: quieter. */
	.host {
		color: var(--on-surface-muted);
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
</style>
