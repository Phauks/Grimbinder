<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		isLinesPart,
		newPartValue,
		ownPartFields,
		PART_NOTES,
		partFields,
		setAt,
		setPartAt
	} from '#lib/core/modes/builder.ts';
	import { type GuideField, type GuideSection } from '#lib/core/modes/format-guide.ts';
	import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderField from './BuilderField.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import BuilderTable from './BuilderTable.svelte';
	import EntryHead from './EntryHead.svelte';
	import PartNoteDialog from './PartNoteDialog.svelte';
	import type { GuideAt } from './guide-at.ts';

	/**
	 * One part of a mode file as its own card (Trevor picked layout B, 2026-11-01): a header band
	 * with the switch for whether the file changes it, its Source and Storyteller instructions and
	 * its guide link, then its settings. A part the file leaves out
	 * shows its settings dimmed but usable, and changing one turns the part on. A list part
	 * (night steps, nominations) holds any number of entries, each with its own kind, settings
	 * and notes.
	 */
	interface Props {
		part: GuideSection;
		value: unknown;
		/** `undefined` leaves the part out of the file (played as standard). */
		onChange: (value: unknown) => void;
		/** How many problems the checker finds in it. */
		problems: number;
		onGuide: (at: GuideAt) => void;
		/**
		 * A part of the game the file is for (Trevor picked one form, 2026-12-17): the game's own
		 * value, shown dimmed while the file leaves the part out, and the game's name.
		 */
		base?: { value: unknown; game: string };
		/** Where the file keeps its parts: `setup`, or `game` for a game's parts. */
		root?: 'setup' | 'game';
		/** What a game that leaves the part out plays with, shown and started from. */
		start?: unknown;
		/** A setting the part's own component edits in `children`, so it has no row here. */
		without?: string;
		/** Its settings are all short, so more of them fit a row. */
		tight?: boolean;
		/** More of the part, under its settings. */
		children?: Snippet;
		/** The part's settings drawn by hand, in place of its fields, from the value they show. */
		settings?: Snippet<[unknown]>;
	}

	let {
		part,
		value: own,
		onChange,
		problems,
		onGuide,
		base,
		root = 'setup',
		start,
		without,
		tight,
		children,
		settings
	}: Props = $props();
	/** What the settings show: the file's own value, else the game's. */
	const value = $derived(own ?? base?.value ?? start);
	/** A game's parts carry no Source or Storyteller instructions of their own. */
	const notesShown = $derived(root === 'setup');

	const name = $derived(modeLabel('part', part.part));
	const path = $derived(`${root}.${part.part}`);
	const section = $derived(`part:${part.part}`);
	const off = $derived(own === undefined);
	const items = $derived(Array.isArray(value) ? value : []);
	const kindOptions = $derived(
		part.kinds.map((k) => ({
			value: k.kind,
			label: modeLabel('kind', k.kind),
			description: k.about
		}))
	);

	const objectOf = (v: unknown): Record<string, unknown> =>
		typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
	const kindOf = (v: unknown) => {
		const kind = objectOf(v).kind;
		return typeof kind === 'string' ? kind : part.kinds[0]?.kind;
	};
	/** A new kind keeps what every kind has (cite, instructions, the part's own fields). */
	function withKind(v: unknown, kind: string) {
		const keep = new Set(partFields(part, undefined).map((f) => f.name));
		const kept = Object.fromEntries(Object.entries(objectOf(v)).filter(([k]) => keep.has(k)));
		return { kind, ...kept };
	}

	/** The Source or Storyteller instructions being edited: the part's, or one entry's. */
	let note = $state<{ field: GuideField; index?: number }>();
	let noteOpen = $state(false);
	function openNote(field: GuideField, index?: number) {
		note = { field, index };
		noteOpen = true;
	}
	const noteTarget = $derived(note?.index === undefined ? value : items[note.index]);
	const noteTitle = (field: GuideField, index?: number) =>
		t('modes.builder.noteFor', {
			note: fieldLabel(part.part, field.name),
			part: index === undefined ? name : t('modes.builder.item', { part: name, number: index + 1 })
		});
	function setNote(next: unknown) {
		if (!note) return;
		const { field, index } = note;
		if (index === undefined) onChange(setPartAt(part, value, [field.name], next));
		else onChange(items.map((x, n) => (n === index ? setAt(x, [field.name], next) : x)));
	}
</script>

<!-- Source and Storyteller instructions: lit when set. -->
{#snippet notes(v: unknown, index?: number)}
	{#each PART_NOTES as field (field.name)}
		{@const set = objectOf(v)[field.name] !== undefined}
		<span data-path="{path}{index === undefined ? '' : `[${index}]`}.{field.name}">
			<IconButton
				icon={field.name === 'cite' ? 'wiki' : 'script'}
				label={noteTitle(field, index)}
				outlined={set}
				data-note={field.name}
				data-set={set ? '' : undefined}
				onclick={() => openNote(field, index)}
			/>
		</span>
	{/each}
{/snippet}

{#snippet kindRow(v: unknown, at: string, change: (next: unknown) => void)}
	{#if part.kinds.length}
		<BuilderRow
			label={t('modes.builder.kind')}
			name="kind"
			path="{at}.kind"
			field="kind"
			onGuide={() => onGuide({ section })}
		>
			<Select
				label="{t('modes.builder.kind')}: {name}"
				hideLabel
				value={kindOf(v)}
				options={kindOptions}
				onChange={(kind) => change(withKind(v, kind))}
			/>
		</BuilderRow>
	{/if}
{/snippet}

{#snippet fieldRows(v: unknown, at: string, change: (field: string, next: unknown) => void)}
	{#each ownPartFields(part, kindOf(v)).filter((f) => f.name !== without) as field (field.name)}
		<BuilderField
			{field}
			parent={part.part}
			path="{at}.{field.name}"
			value={objectOf(v)[field.name]}
			onChange={(next) => change(field.name, next)}
			onGuide={() => onGuide({ section, field: field.name })}
		/>
	{/each}
{/snippet}

<BuilderTable {path} {off} {tight} part={part.part}>
	{#snippet head()}
		<div class="head">
			{#if !part.list}
				<Toggle
					label={t('modes.builder.partOn', { part: name })}
					hideLabel
					checked={!off}
					onChange={(on) => onChange(on ? (value ?? newPartValue(part)) : undefined)}
				/>
			{/if}
			<span class="name">
				<span>{name}</span>
				<code>{part.part}</code>
			</span>
			{#if part.list}
				<CountBadge count={items.length} />
			{/if}
			{#if problems > 0}
				<CountBadge count={problems} warn />
			{/if}
			{#if base}
				<span class="from" data-testid="game-part-from">
					{own === undefined
						? t('modes.builder.fromGame', { game: base.game })
						: t('modes.builder.changed')}
				</span>
			{/if}
			<span class="end">
				{#if !part.list && notesShown}{@render notes(value)}{/if}
				<IconButton
					icon="glossary"
					label={t('modes.builder.guideFor', { setting: name })}
					onclick={() => onGuide({ section })}
				/>
			</span>
		</div>
	{/snippet}

	{#if settings}
		{@render settings(value)}
		{@render children?.()}
	{:else if !part.list}
		{@render kindRow(value, path, (next) => onChange(next))}
		{@render fieldRows(value, path, (field, next) =>
			onChange(setPartAt(part, value, [field], next))
		)}
		{@render children?.()}
	{:else if isLinesPart(part)}
		<div class="span">
			<TextListField
				label={name}
				values={items.map((v) => (typeof v === 'string' ? v : ''))}
				onChange={(lines) => onChange(lines.length ? lines : undefined)}
				rowLabel={(n) => t('modes.builder.line', { number: n })}
				removeLabel={(n) => t('modes.builder.removeLine', { number: n })}
				addLabel={t('modes.builder.addLine')}
			/>
		</div>
	{:else}
		{#each items as item, i (i)}
			{@const at = `${path}[${i}]`}
			{@const change = (next: unknown) => onChange(items.map((x, n) => (n === i ? next : x)))}
			<EntryHead
				path={at}
				name={t('modes.builder.item', { part: name, number: i + 1 })}
				removeLabel={t('modes.builder.removeItem', { part: name, number: i + 1 })}
				onRemove={() => {
					const next = items.filter((_, n) => n !== i);
					onChange(next.length ? next : undefined);
				}}
			>
				{#if notesShown}{@render notes(item, i)}{/if}
			</EntryHead>
			{@render kindRow(item, at, change)}
			{@render fieldRows(item, at, (field, next) => change(setAt(item, [field], next)))}
		{/each}
		<div class="span">
			<Button icon="add" onclick={() => onChange([...items, newPartValue(part)])}>
				{t('modes.builder.addItem', { part: name })}
			</Button>
		</div>
	{/if}
</BuilderTable>

{#if note}
	{@const field = note.field}
	{@const index = note.index}
	<PartNoteDialog
		bind:open={noteOpen}
		title={noteTitle(field, index)}
		{field}
		parent={part.part}
		path="{path}{index === undefined ? '' : `[${index}]`}.{field.name}"
		value={objectOf(noteTarget)[field.name]}
		onChange={setNote}
		onGuide={() => onGuide({ section, field: field.name })}
	/>
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.name {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	code {
		color: var(--on-surface-muted);
		font-size: 0.8em;
		font-weight: var(--text-weight);
	}
	.from {
		color: var(--on-surface-muted);
		font-style: italic;
		font-weight: var(--text-weight);
	}
	.end {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		margin-inline-start: auto;
	}
	/* A list's lines and Add take the card's whole width. */
	.span {
		grid-column: 1 / -1;
	}
</style>
