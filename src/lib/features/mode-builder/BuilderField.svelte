<script lang="ts">
	import { untrack } from 'svelte';
	import { fieldControl } from '#lib/core/modes/builder.ts';
	import { type GuideField } from '#lib/core/modes/format-guide.ts';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { gameDealtTypes } from '#lib/core/rules/setup/distribution.ts';
	import { gameRuleset, typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import BuilderRow from './BuilderRow.svelte';
	import CharactersField from './CharactersField.svelte';
	import JsonField from './JsonField.svelte';
	import LinksField from './LinksField.svelte';
	import { secondsText } from './seconds-text.ts';

	/**
	 * One field of a mode file as a setting on its card: its name and the file's key for it, its control
	 * chosen from the type the format guide gives it (core/modes/builder.ts), and a link to the
	 * guide's row for it (Trevor, 2026-11-01: "each setting should have a link to the specific
	 * part of the mode creation guide"), which stands in for a description under the label.
	 * Problems are listed in the output beside the form, so nothing here moves as they come
	 * and go.
	 */
	interface Props {
		field: GuideField;
		/** The part (or `file`) it belongs to, for labels read differently in one part. */
		parent: string;
		/** Where it is in the file, as a problem names it (`setup.pool.count`), to jump to it. */
		path: string;
		value: unknown;
		/** `undefined` leaves an optional field out of the file. */
		onChange: (value: unknown) => void;
		/** Opens the format guide at this field. */
		onGuide: () => void;
		/** What a text, or a list of text, may be: ids the file gives elsewhere, by name. */
		choices?: readonly { value: string; label: string }[];
	}

	let { field, parent, path, value, onChange, onGuide, choices }: Props = $props();
	const labelId = $props.id();

	/** A choice's option, in the app's words for the format's own values. */
	const option = (v: string) => ({ value: v, label: modeLabel('value', v) });
	const ctl = $derived.by(() => {
		const own = fieldControl(field);
		if (own.kind === 'choice' || own.kind === 'choices')
			return { kind: own.kind, options: own.values.map(option) };
		if (!choices) return own;
		return { kind: own.kind === 'texts' ? 'choices' : 'choice', options: choices } as const;
	});
	const label = $derived(fieldLabel(parent, field.name));
	/** Whole numbers offered in a drop-down (Trevor: number steppers are drop-downs). */
	const WHOLE_MAX = 20;
	const NONE = '';

	const text = (v: unknown) => (typeof v === 'string' ? v : '');
	const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
	const object = (v: unknown): Record<string, unknown> =>
		typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
	const wholeOptions = $derived([
		...(field.required ? [] : [{ value: NONE, label: t('common.none') }]),
		...(ctl.kind === 'whole' && ctl.values
			? ctl.values
			: Array.from({ length: WHOLE_MAX + 1 }, (_, n) => String(n))
		).map((n) => ({ value: n, label: n }))
	]);
	/** Typed numbers, kept as typed until they read as a list. */
	let numbersText = $state('');
	// Follows the file when it changes elsewhere (another mode opened), not while typing.
	$effect(() => {
		const next = list(value).join(', ');
		untrack(() => {
			const typed = numbersText
				.split(/[\s,]+/)
				.filter(Boolean)
				.join(', ');
			if (typed !== next) numbersText = next;
		});
	});
	function setNumbers(typed: string) {
		numbersText = typed;
		const parts = typed
			.split(/[\s,]+/)
			.filter(Boolean)
			.map(Number);
		onChange(parts.length ? parts : field.required ? [] : undefined);
	}
	const multiline = $derived(
		ctl.kind === 'text' && (field.name === 'about' || field.name === 'instructions')
	);
	/** Lists and blocks of text take the card's whole width. */
	const WIDE_KINDS = new Set(['texts', 'characters', 'links', 'json', 'counts']);
	const wide = $derived(multiline || WIDE_KINDS.has(ctl.kind));
</script>

<BuilderRow
	{label}
	name={field.name}
	{path}
	{labelId}
	{onGuide}
	field={field.name}
	{wide}
	inline={ctl.kind === 'boolean'}
>
	{#if ctl.kind === 'boolean'}
		<Toggle
			{label}
			hideLabel
			checked={value === true}
			onChange={(on) => onChange(on ? true : field.required ? false : undefined)}
		/>
	{:else if ctl.kind === 'choice'}
		<Select
			labelledBy={labelId}
			{label}
			value={text(value)}
			options={[
				...(field.required ? [] : [{ value: NONE, label: t('common.none') }]),
				...ctl.options
			]}
			onChange={(v) => onChange(v === NONE ? undefined : v)}
		/>
	{:else if ctl.kind === 'whole'}
		<Select
			labelledBy={labelId}
			{label}
			value={typeof value === 'number' ? String(value) : NONE}
			options={wholeOptions}
			onChange={(v) => onChange(v === NONE ? undefined : Number(v))}
		/>
	{:else if ctl.kind === 'seconds'}
		{@const offers = ctl.values.map(Number)}
		<NumberSelect
			labelledBy={labelId}
			{label}
			max={Math.max(...offers)}
			values={offers}
			value={typeof value === 'number' ? value : 0}
			format={secondsText}
			onchange={onChange}
		/>
	{:else if ctl.kind === 'choices'}
		<Select
			labelledBy={labelId}
			{label}
			multiple
			placeholder={t('common.none')}
			values={list(value).filter((v): v is string => typeof v === 'string')}
			options={[...ctl.options]}
			onValuesChange={(vs) => onChange(vs.length ? vs : field.required ? [] : undefined)}
		/>
	{:else if ctl.kind === 'texts'}
		<TextListField
			{label}
			values={list(value).map(text)}
			onChange={(vs) => onChange(vs.length ? vs : field.required ? [] : undefined)}
			rowLabel={(n) => t('modes.builder.line', { number: n })}
			removeLabel={(n) => t('modes.builder.removeLine', { number: n })}
			addLabel={t('modes.builder.addLine')}
		/>
	{:else if ctl.kind === 'numbers'}
		<TextField
			{label}
			hideLabel
			inputmode="numeric"
			value={numbersText}
			filter={(v) => v.replace(/[^\d,\s]/g, '')}
			oninput={setNumbers}
		/>
	{:else if ctl.kind === 'characters'}
		<CharactersField
			{label}
			ids={list(value).filter((v): v is CharacterId => typeof v === 'string')}
			onChange={(ids) => onChange(ids.length ? ids : field.required ? [] : undefined)}
		/>
	{:else if ctl.kind === 'links'}
		<LinksField
			links={list(value)}
			onChange={(links) => onChange(links.length ? links : field.required ? [] : undefined)}
		/>
	{:else if ctl.kind === 'counts'}
		<div class="counts">
			{#each gameDealtTypes(gameRuleset()) as type (type)}
				{@const counts = object(value)}
				<NumberSelect
					label={typeLabel(type)}
					min={0}
					max={WHOLE_MAX}
					value={typeof counts[type] === 'number' ? (counts[type] as number) : 0}
					onchange={(n) => {
						const next = { ...counts, [type]: n };
						if (n === 0) delete next[type];
						onChange(Object.keys(next).length || field.required ? next : undefined);
					}}
				/>
			{/each}
		</div>
	{:else if ctl.kind === 'range'}
		{@const range = object(value)}
		<div class="counts">
			{#each ['min', 'max'] as end (end)}
				<Select
					label={t(end === 'min' ? 'modes.builder.min' : 'modes.builder.max')}
					value={typeof range[end] === 'number' ? String(range[end]) : NONE}
					options={[
						{ value: NONE, label: t('common.none') },
						...wholeOptions.filter((o) => o.value !== NONE)
					]}
					onChange={(v) => {
						const next = { ...range, [end]: v === NONE ? undefined : Number(v) };
						if (next[end] === undefined) delete next[end];
						onChange(Object.keys(next).length ? next : undefined);
					}}
				/>
			{/each}
		</div>
	{:else if ctl.kind === 'json'}
		<JsonField {label} {value} {onChange} />
	{:else}
		<TextField
			{label}
			hideLabel
			type={ctl.kind === 'link' ? 'url' : 'text'}
			{multiline}
			rows={3}
			value={text(value)}
			oninput={(v) => onChange(v === '' && !field.required ? undefined : v)}
		/>
	{/if}
</BuilderRow>

<style>
	.counts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
