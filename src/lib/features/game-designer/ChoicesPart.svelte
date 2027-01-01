<script lang="ts">
	import {
		CHOICE_DRAWS,
		CHOICE_NAME_LENGTH,
		CHOICE_SEEN,
		CHOOSERS,
		CHOICE_FROM,
		MOST_CHOSEN_NUMBER,
		MOST_SECRET_CHOICES,
		OPTION_NAME_LENGTH
	} from '#lib/core/data/ruleset/parts/secretChoices.ts';
	import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
	import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
	import ChoiceIcon from '#lib/features/secret-choice/ChoiceIcon.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AddRow from '#lib/ui/primitives/AddRow.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import {
		canAddOption,
		canRemoveOption,
		changedChoice,
		CHOICE_ICONS,
		newChoice,
		newOption,
		setOption,
		WINS_OF,
		withoutOption
	} from './choice-edit.ts';

	/**
	 * What players of a game choose in secret (its `secretChoices` part, plan M247; Trevor picked
	 * the look 2027-01-01): each with its name, who chooses and who wins, and the list to choose
	 * from, with what each thing in it beats. The ids in the file are made here and never shown.
	 */
	interface Props {
		/** The part as the file or its game has it. */
		value: unknown;
		onChange: (choices: readonly SecretChoiceRule[]) => void;
	}

	let { value, onChange }: Props = $props();

	const choices = $derived(Array.isArray(value) ? (value as SecretChoiceRule[]) : []);
	const label = (field: string) => fieldLabel('secretChoices', field);
	const set = (i: number, change: Partial<SecretChoiceRule>) =>
		onChange(choices.map((c, n) => (n === i ? changedChoice(c, change) : c)));

	const named = (value: string) => modeLabel('value', value);
	const SETTINGS = [
		{ field: 'from', values: () => CHOICE_FROM, say: named },
		{ field: 'who', values: () => CHOOSERS, say: named },
		{
			field: 'wins',
			values: (choice: SecretChoiceRule) => WINS_OF[choice.from],
			say: (v: string) => t(`modes.value.secretChoices.wins.${v as SecretChoiceRule['wins']}`)
		},
		{
			field: 'draw',
			values: () => CHOICE_DRAWS,
			say: (v: string) => (v === 'nobody' ? t('modes.choices.noWinner') : named(v))
		},
		{
			field: 'seen',
			values: () => CHOICE_SEEN,
			say: (v: string) => t(`secret-choice.seen.${v as SecretChoiceRule['seen']}`)
		}
	] as const;

	/** The thing whose picture is being chosen. */
	let picking = $state.raw<{ choice: number; option: number; anchor: HTMLElement }>();
	const icons = $derived.by(() => {
		const now = picking && choices[picking.choice]?.options?.[picking.option]?.icon;
		return now && !CHOICE_ICONS.includes(now) ? [now, ...CHOICE_ICONS] : CHOICE_ICONS;
	});
</script>

<div class="choices" data-testid="choices-part">
	{#each choices as choice, i (choice.id ?? i)}
		{@const path = `game.secretChoices[${i}]`}
		{@const name = choice.name || t('modes.choices.one')}
		{@const options = choice.options ?? []}
		<section data-path={path} data-testid="choice-card">
			<div class="top">
				<div class="name" data-path="{path}.name">
					<TextField
						label={label('name')}
						hideLabel
						value={choice.name ?? ''}
						maxlength={CHOICE_NAME_LENGTH}
						oninput={(text) => set(i, { name: text })}
					/>
				</div>
				<DeleteButton
					label={t('modes.choices.remove', { name })}
					onclick={() => onChange(choices.filter((_, n) => n !== i))}
				/>
			</div>
			<div class="set">
				{#each SETTINGS as { field, values, say } (field)}
					<BuilderRow label={label(field)} path="{path}.{field}">
						<Select
							label={label(field)}
							hideLabel
							value={choice[field] as string}
							options={values(choice).map((v) => ({ value: v as string, label: say(v) }))}
							onChange={(v) => set(i, { [field]: v })}
						/>
					</BuilderRow>
				{/each}
				{#if choice.from === 'number'}
					<BuilderRow label={label('most')} path="{path}.most">
						<NumberSelect
							label={label('most')}
							hideLabel
							min={1}
							max={MOST_CHOSEN_NUMBER}
							value={choice.most ?? 1}
							onchange={(most) => set(i, { most })}
						/>
					</BuilderRow>
				{/if}
			</div>
			{#if choice.from === 'list'}
				<div class="list" data-path="{path}.options">
					<span></span>
					<span class="head" aria-hidden="true">{label('name')}</span>
					<span class="head" aria-hidden="true">{fieldLabel('options', 'beats')}</span>
					<span></span>
					{#each options as option, n (option.id ?? n)}
						{@const thing = option.name || t('modes.choices.oneOption')}
						<button
							type="button"
							class="icon"
							aria-label={t('modes.stats.icon', { name: thing })}
							aria-haspopup="dialog"
							data-path="{path}.options[{n}].icon"
							onclick={(e) => (picking = { choice: i, option: n, anchor: e.currentTarget })}
							><ChoiceIcon icon={option.icon} /></button
						>
						<div data-path="{path}.options[{n}].name">
							<TextField
								label={label('name')}
								hideLabel
								value={option.name}
								maxlength={OPTION_NAME_LENGTH}
								oninput={(text) => set(i, { options: setOption(options, n, { name: text }) })}
							/>
						</div>
						<div class="beats" data-path="{path}.options[{n}].beats">
							<Select
								label={t('modes.choices.beats', { name: thing })}
								hideLabel
								multiple
								disabled={choice.wins !== 'beats'}
								placeholder={t('modes.choices.beatsNone')}
								values={[...(option.beats ?? [])]}
								options={options
									.filter((o) => o.id !== option.id)
									.map((o) => ({ value: o.id, label: o.name || t('modes.choices.oneOption') }))}
								onValuesChange={(beats) =>
									set(i, {
										options: setOption(options, n, { beats: beats.length ? beats : undefined })
									})}
							/>
						</div>
						<DeleteButton
							label={t('modes.choices.remove', { name: thing })}
							disabled={!canRemoveOption(options)}
							onclick={() => set(i, { options: withoutOption(options, n) })}
						/>
					{/each}
				</div>
				<AddRow
					label={t('modes.choices.addOption')}
					disabled={!canAddOption(options)}
					onclick={() => set(i, { options: [...options, newOption(options)] })}
				/>
			{/if}
		</section>
	{/each}
	<AddRow
		label={t('modes.choices.add')}
		disabled={choices.length >= MOST_SECRET_CHOICES}
		onclick={() => onChange([...choices, newChoice(choices)])}
	/>
</div>

<Popover
	bind:open={() => !!picking, (open) => !open && (picking = undefined)}
	title={fieldLabel('options', 'icon')}
	anchor={picking?.anchor}
	wide
>
	{#if picking}
		{@const { choice, option } = picking}
		{@const options = choices[choice]?.options ?? []}
		<ChoiceGroup
			label={fieldLabel('options', 'icon')}
			hideLabel
			layout="row"
			value={options[option]?.icon ?? ''}
			options={icons.map((icon) => ({ value: icon, label: icon }))}
			onChange={(icon) => {
				set(choice, { options: setOption(options, option, { icon }) });
				picking = undefined;
			}}
		>
			{#snippet item(one)}<span class="one"><ChoiceIcon icon={one.value} /></span>{/snippet}
		</ChoiceGroup>
	{/if}
</Popover>

<style>
	.choices {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	section {
		display: grid;
		gap: var(--space-2);
		padding-bottom: var(--space-3);
		border-bottom: 1px solid var(--border); /* px-ok: hairline */
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.icon {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--button-radius);
		background: var(--surface-raised);
		cursor: pointer;
	}
	.one {
		display: inline-grid;
		place-items: center;
		min-width: 1.5em;
		--choice-icon: 1.4rem;
	}
	/* Three to a row, two where the card is narrow. */
	.set {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-1) var(--space-3);
	}
	.list {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	.head {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.beats {
		min-width: 0;
	}
	@container builder (max-width: 30rem) {
		.set {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
