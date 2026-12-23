<script lang="ts">
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import type { CharacterId, PlayerName } from '#lib/core/data/index.ts';
	import { argName, type EntryField, type EntryValues } from '#lib/core/item-tests/entry-forms.ts';
	import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
	import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
	import { GENERAL_DEATH_CAUSES } from '#lib/core/model/types.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { english } from '#lib/i18n/english.ts';
	import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import CharactersField from './CharactersField.svelte';
	import CardCountsField from './table/CardCountsField.svelte';
	import CardsField from './table/CardsField.svelte';
	import RoleBadge from './table/RoleBadge.svelte';
	import JsonField from './JsonField.svelte';
	import { causeName, isClocktower, playersOf } from './test-lines.ts';
	import { roundKey } from './rounds/round-lines.ts';
	import type { TestTable } from './test-table.ts';

	/**
	 * One question of a test's step or check (`core/item-tests/entry-forms.ts`), with the control
	 * its kind of answer needs: a player of the test, a character, a team of the game, a number.
	 */
	interface Props {
		field: EntryField;
		values: EntryValues;
		test: AnyItemTest;
		table: TestTable;
		onChange: (value: unknown) => void;
	}

	let { field, values, test, table, onChange }: Props = $props();

	/**
	 * A question of a game the app runs or answer of the same key as a board game's may
	 * be another thing.
	 */
	const wording = (name: string, own: string | undefined, key: string) => {
		const found = own && own in english ? own : key;
		return found in english ? t(found as PlainMessageKey) : name;
	};
	const label = $derived.by(() => {
		const name = argName(field.key) ?? field.key;
		const own = table.night
			? `night-designer.field.${name}`
			: table.word
				? `word-designer.field.${name}`
				: table.round && roundKey(table.round, 'field', name);
		return wording(name, own, `modes.tests.field.${name}`);
	});
	const optionLabel = (name: string) =>
		wording(
			name,
			table.word
				? `word-designer.option.${name}`
				: table.round && roundKey(table.round, 'option', name),
			`modes.tests.option.${name}`
		);
	const value = $derived(values[field.key]);
	const text = $derived(value === undefined ? undefined : String(value));
	const clear = $derived(field.optional ? () => onChange(undefined) : undefined);
	const players = $derived(playersOf(test, table));
	const playerOptions = $derived(players.map((p, i) => ({ value: String(i), label: p.name })));
	const characterOptions = $derived(table.choices.map((c) => ({ value: c.id, label: c.name })));
	/** A seat named by the character cast there reads as its place. */
	const place = (ref: unknown) =>
		String(typeof ref === 'string' ? (test.cast ?? []).indexOf(ref) : ref);

	const cards = $derived(table.cards ?? []);
	/** The centre's cards, where a question may name one, by the name its tests give each. */
	const centreOptions = $derived(
		Array.from({ length: field.centre ? (table.night?.night.cards?.centre ?? 0) : 0 }, (_, i) => ({
			value: `centre-${i}`,
			label: t('one-night.centre', { number: i + 1 })
		}))
	);
	const isCentre = (option: string) => option.startsWith('centre-');
	/** The seats and centre cards picked, seats first, in order. */
	const placesOf = (picked: string[]) => [
		...picked
			.filter((p) => !isCentre(p))
			.map(Number)
			.toSorted((a, b) => a - b),
		...picked.filter(isCentre).toSorted()
	];
	/** The hours on a die, where players roll one. */
	const hours = $derived(table.night?.night.dice?.sides ?? 1);
	const listed = $derived(Array.isArray(value) ? (value as unknown[]) : []);

	const yesNo = $derived([
		{ value: 'true', label: optionLabel('yes') },
		{ value: 'false', label: optionLabel('no') }
	]);
	/** The options of the kinds that are one of a few. */
	const options = $derived.by(() => {
		switch (field.kind) {
			case 'choice':
				return (field.of ?? []).map((o) => ({ value: o, label: optionLabel(o) }));
			case 'boolean':
				return yesNo;
			case 'team':
				return table.ruleset.alignments
					.filter((a) => !field.of || field.of.includes(a.id))
					.map((a) => ({ value: a.id as string, label: a.name }));
			case 'type':
				return table.ruleset.types.map((type) => ({ value: type.id as string, label: type.many }));
			case 'game': {
				const named = rulesetById(String(value));
				return [table.ruleset, ...(named && named.id !== table.ruleset.id ? [named] : [])].map(
					(g) => ({ value: g.id, label: g.name })
				);
			}
			case 'label': {
				const from = table.characters.get(String(values.character) as CharacterId);
				return [...new Set([...(from?.reminders ?? []), ...(from?.remindersGlobal ?? [])])].map(
					(r) => ({ value: r as string, label: r as string })
				);
			}
			case 'card':
				return cards;
			default:
				return [];
		}
	});
	const causes = $derived([
		{ value: '', label: t('common.none') },
		...GENERAL_DEATH_CAUSES.filter((c) => c !== 'exile' || isClocktower(table)).map((c) => ({
			value: c as string,
			label: causeName(c, table)
		})),
		...characterOptions
	]);
	const probes = $derived(
		Object.entries(table.forms.kit.probes)
			.filter(([, p]) => !p.game || players.length > 0)
			.map(([id, p]) => ({ value: id, label: id, description: p.about }))
	);
	const numbers = Array.from({ length: SEAT_NAMES.length + 1 }, (_, n) => n);
</script>

{#snippet player(option: { value: string; label: string })}
	{@const seat = players[Number(option.value)]}
	{#if isCentre(option.value)}
		{option.label}
	{:else if table.roles && seat}
		<RoleBadge game={table.roles} role={seat.id} player={seat.name} />
	{:else}
		<CharacterPiece
			template="badge"
			interactive={false}
			characterId={seat?.id}
			character={seat?.character}
			playerName={seat?.name ?? (option.label as PlayerName)}
		/>
	{/if}
{/snippet}
{#snippet character(option: { value: string; label: string })}
	{@const found = table.characters.get(option.value as CharacterId)}
	{#if found}
		<CharacterPiece template="badge" interactive={false} character={found} />
	{:else}
		{option.label}
	{/if}
{/snippet}

{#if field.kind === 'seat'}
	<Select
		{label}
		value={text === undefined ? undefined : place(value)}
		options={playerOptions}
		item={player}
		selected={player}
		placeholder={t('common.none')}
		onChange={(v) => onChange(Number(v))}
		onClear={clear}
	/>
{:else if field.kind === 'seats'}
	<Select
		{label}
		multiple
		values={listed.map((ref) => (isCentre(String(ref)) ? String(ref) : place(ref)))}
		options={[...playerOptions, ...centreOptions]}
		item={player}
		placeholder={t('common.none')}
		onValuesChange={(v) => onChange(placesOf(v))}
	/>
{:else if field.kind === 'character' || field.kind === 'cause'}
	<Combobox
		{label}
		value={field.kind === 'cause' ? (text ?? '') : text}
		options={field.kind === 'cause' ? causes : characterOptions}
		item={character}
		placeholder={t('common.none')}
		empty={t('common.none')}
		onChange={(v) => onChange(v || undefined)}
	/>
{:else if field.kind === 'probe'}
	<Combobox
		{label}
		value={text}
		options={probes}
		placeholder={t('common.none')}
		empty={t('common.none')}
		onChange={(v) => onChange(v || undefined)}
	/>
{:else if field.kind === 'characters'}
	<CharactersField {label} ids={(value as CharacterId[] | undefined) ?? []} {onChange} />
{:else if (field.kind === 'number' || field.kind === 'players') && !field.optional}
	<NumberSelect
		{label}
		value={Number(value ?? 1)}
		min={field.kind === 'players' ? 1 : 0}
		max={SEAT_NAMES.length}
		onchange={(n) => onChange(n)}
	/>
{:else if field.kind === 'number' || field.kind === 'players'}
	<Select
		{label}
		value={text}
		options={numbers.map((n) => ({ value: String(n), label: String(n) }))}
		placeholder={t('common.none')}
		onChange={(v) => onChange(Number(v))}
		onClear={clear}
	/>
{:else if field.kind === 'cards'}
	<CardsField {label} {cards} value={(value as string[] | undefined) ?? []} {onChange} />
{:else if field.kind === 'choices'}
	<CardsField
		{label}
		cards={(field.of ?? []).map((o) => ({ value: o, label: optionLabel(o) }))}
		value={listed.map(String)}
		{onChange}
	/>
{:else if field.kind === 'cardCounts'}
	<CardCountsField
		{label}
		{cards}
		value={(value as Record<string, number> | undefined) ?? {}}
		{onChange}
	/>
	<!-- eslint-disable grim/names-as-badges -- accessible names only, under each player's badge -->
{:else if field.kind === 'rolls'}
	<!-- One roll for each player, or two where the game gives each two dice. -->
	<div class="each" role="group" aria-label={label}>
		{#each playerOptions as { label: who }, i (i)}
			<div class="seat">
				<PlayerBadge name={who} />
				{#each [listed[i] ?? 1].flat() as roll, die (die)}
					<NumberSelect
						label={who}
						hideLabel
						min={1}
						max={hours}
						value={Number(roll)}
						onchange={(n) =>
							onChange(
								listed.with(i, Array.isArray(listed[i]) ? (listed[i] as number[]).with(die, n) : n)
							)}
					/>
				{/each}
			</div>
		{/each}
	</div>
{:else if field.kind === 'pointsAt'}
	<div class="each" role="group" aria-label={label}>
		{#each playerOptions as { label: who }, i (i)}
			<div class="seat">
				<PlayerBadge name={who} />
				<Select
					label={who}
					hideLabel
					value={listed[i] === null ? undefined : place(listed[i])}
					options={[...playerOptions]}
					placeholder={t('common.none')}
					onChange={(v) => onChange(listed.with(i, Number(v)))}
					onClear={field.blank ? () => onChange(listed.with(i, null)) : undefined}
				/>
			</div>
		{/each}
	</div>
{:else if field.kind === 'yesNoAt'}
	<div class="each" role="group" aria-label={label}>
		{#each playerOptions as { label: who }, i (i)}
			<div class="seat">
				<PlayerBadge name={who} />
				<Select
					label={who}
					hideLabel
					value={typeof listed[i] === 'boolean' ? String(listed[i]) : undefined}
					options={yesNo}
					placeholder={t('common.none')}
					onChange={(v) => onChange(listed.with(i, v === 'true'))}
					onClear={field.blank ? () => onChange(listed.with(i, null)) : undefined}
				/>
			</div>
		{/each}
	</div>
{:else if field.kind === 'points'}
	<div class="each" role="group" aria-label={label}>
		{#each playerOptions as { label: who }, i (i)}
			<div class="seat">
				<PlayerBadge name={who} />
				<NumberSelect
					label={who}
					hideLabel
					max={SEAT_NAMES.length}
					value={Number(listed[i] ?? 0)}
					onchange={(n) => onChange(listed.with(i, n))}
				/>
			</div>
		{/each}
	</div>
	<!-- eslint-enable grim/names-as-badges -->
{:else if field.kind === 'texts'}
	<TextListField
		{label}
		values={listed.map(String)}
		{onChange}
		rowLabel={(number) => t('word-designer.wordAt', { number })}
		removeLabel={(number) => t('word-designer.removeWordAt', { number })}
		addLabel={t('word-designer.addWord')}
	/>
{:else if field.kind === 'json'}
	<div class="json">
		<span>{label}</span>
		<JsonField {label} {value} {onChange} />
	</div>
{:else if field.kind === 'text'}
	<TextField {label} value={text ?? ''} oninput={(v) => onChange(v || undefined)} />
{:else}
	<Select
		{label}
		value={text}
		options={[...options]}
		disabled={!options.length}
		placeholder={t('common.none')}
		onChange={(v) => onChange(field.kind === 'boolean' ? v === 'true' : v)}
		onClear={clear}
	/>
{/if}

<style>
	.each {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.seat {
		display: grid;
		justify-items: start;
		gap: var(--space-1);
	}
	.seat > :global(:not(:first-child)) {
		width: 100%;
	}
	.json {
		display: grid;
		gap: var(--space-1);
	}
</style>
