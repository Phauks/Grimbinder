<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		cardFields,
		isLinesPart,
		newPartValue,
		setPartAt,
		withKind
	} from '#lib/core/modes/builder.ts';
	import { entryWith, writesIds } from '#lib/core/modes/entry-ids.ts';
	import { INSTRUCTIONS } from '#lib/core/modes/guide-fields.ts';
	import { runsDraftSection } from '#lib/core/modes/index.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import BuilderField from './BuilderField.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import BuilderTable from './BuilderTable.svelte';
	import type { Designer } from './designer.svelte.ts';
	import EntryHead from './EntryHead.svelte';
	import CardHead from './steps/CardHead.svelte';
	import { cardLabel, guideOf, isGameCard, teamsOf, typeOptions } from './steps/steps.ts';

	/**
	 * One rule in use as its own card: its name with a way to take it away, then its settings. A
	 * list (night steps, character types) holds any number of entries, each with its own settings.
	 * A rule the app doesn't run itself asks what its host does.
	 */
	interface Props {
		designer: Designer;
		/** The part of the file (`game.day`, `setup.pool`). */
		card: string;
		/** What a game that leaves the part out plays with, shown and started from. */
		start?: unknown;
		/** Its settings are all short, so more of them fit a row. */
		tight?: boolean;
		/** More of the part, under its settings. */
		children?: Snippet;
		/** The part's settings drawn by hand, in place of its fields, from the value they show. */
		settings?: Snippet<[unknown]>;
	}
	let { designer, card, start, tight, children, settings }: Props = $props();

	const part = $derived(guideOf(card));
	const root = $derived(isGameCard(card) ? 'game' : 'setup');
	const value = $derived(
		(root === 'game' ? designer.gameParts : designer.setupParts)[part.part] ?? start
	);
	const name = $derived(cardLabel(card));
	const items = $derived(Array.isArray(value) ? value : []);
	const kindOptions = $derived(
		part.kinds.map((k) => ({
			value: k.kind,
			label: modeLabel('kind', k.kind),
			description: k.about
		}))
	);
	function onChange(next: unknown) {
		if (root === 'game') designer.setGamePart(part.part, next);
		else designer.set(['setup', part.part], next);
	}

	const objectOf = (v: unknown): Record<string, unknown> =>
		typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
	const textOf = (v: unknown) => (typeof v === 'string' ? v : '');
	const kindOf = (v: unknown) => {
		const { kind } = objectOf(v);
		return typeof kind === 'string' ? kind : part.kinds[0]?.kind;
	};

	/** The host runs it, as the app has nothing for it: what they do is part of the rule. */
	const hosted = $derived(
		root === 'setup' && !isLinesPart(part) && !runsDraftSection(designer.setupParts, part.part)
	);
	const fieldsOf = (v: unknown) => [
		...cardFields(part, kindOf(v)).shown.filter((f) => f.name !== 'id' || !writesIds(part.part)),
		...(hosted || objectOf(v).instructions !== undefined ? [INSTRUCTIONS] : [])
	];
	/** The sides and types of the game, for the settings that name one. */
	const choicesFor = (field: string) => {
		if (part.part !== 'types') return undefined;
		if (field === 'shownWith') return typeOptions(designer);
		return field === 'alignment'
			? teamsOf(designer).map((team) => ({
					value: textOf(team.id),
					label: textOf(team.name) || t('common.none')
				}))
			: undefined;
	};
	const entryName = (v: unknown, i: number) =>
		textOf(objectOf(v).name) ||
		textOf(objectOf(v).many) ||
		textOf(objectOf(v).term) ||
		t('modes.builder.item', { part: name, number: i + 1 });
	const setEntry = (i: number, next: unknown) =>
		onChange(items.with(i, entryWith(designer.file, part.part, items, i, objectOf(next))));
</script>

{#snippet rows(v: unknown, at: string, change: (next: unknown) => void)}
	{#if part.kinds.length}
		<BuilderRow label={t('modes.builder.kind')} path="{at}.kind" field="kind">
			<Select
				label="{t('modes.builder.kind')}: {name}"
				hideLabel
				value={kindOf(v)}
				options={kindOptions}
				onChange={(kind) => change(withKind(part, v, kind))}
			/>
		</BuilderRow>
	{/if}
	{#each fieldsOf(v) as field (field.name)}
		<BuilderField
			{field}
			parent={part.part}
			path="{at}.{field.name}"
			value={objectOf(v)[field.name]}
			choices={choicesFor(field.name)}
			onChange={(next) => change(setPartAt(part, v, [field.name], next))}
		/>
	{/each}
{/snippet}

<BuilderTable path={card} {tight} part={part.part}>
	{#snippet head()}
		<CardHead {designer} {card} count={part.list ? items.length : undefined} />
	{/snippet}

	{#if settings}
		{@render settings(value)}
		{@render children?.()}
	{:else if !part.list}
		{@render rows(value, card, onChange)}
		{@render children?.()}
	{:else if isLinesPart(part)}
		<div class="span">
			<TextListField
				label={name}
				path={card}
				values={items.map(textOf)}
				onChange={(lines) => onChange(lines.length ? lines : undefined)}
				rowLabel={(n) => t('modes.builder.line', { number: n })}
				removeLabel={(n) => t('modes.builder.removeLine', { number: n })}
				addLabel={t('modes.builder.addLine')}
			/>
		</div>
	{:else}
		{#each items as item, i (i)}
			{@const at = `${card}[${i}]`}
			{@const entry = entryName(item, i)}
			<EntryHead
				path={at}
				name={entry}
				removeLabel={t('modes.designer.removeCard', { part: entry })}
				onRemove={() => {
					const next = items.toSpliced(i, 1);
					onChange(next.length ? next : undefined);
				}}
			/>
			{@render rows(item, at, (next) => setEntry(i, next))}
		{/each}
		<div class="span">
			<Button icon="add" onclick={() => onChange([...items, newPartValue(part)])}>
				{t('modes.builder.addItem', { part: name })}
			</Button>
		</div>
	{/if}
</BuilderTable>

<style>
	/* A list's lines and Add take the card's whole width. */
	.span {
		grid-column: 1 / -1;
	}
</style>
