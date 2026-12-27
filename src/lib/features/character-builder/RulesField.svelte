<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import { ruleRows, withRule, type RuleRow } from '#lib/core/rules/character-builder-rules.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import { summaryOf } from '#lib/core/data/field-spec.ts';
	import { type CharacterFields } from '#lib/core/rules/character-builder.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import RuleDialog from './RuleDialog.svelte';

	/**
	 * The character's rules, one row each with a ⋯ to change or remove it, and Add a rule (M62,
	 * Trevor picked option A, 2026-11-09). Rules the character has but the builder can't edit
	 * one by one are still rows, edited as their rules text.
	 */
	interface Props {
		fields: CharacterFields;
		/** Characters a rule can name (a jinx's partner). */
		characters: readonly Character[];
		/** The character's game, whose words name its types. */
		ruleset: Ruleset;
		onchange: (rules: Record<string, unknown> | undefined) => void;
	}

	let { fields, characters, ruleset, onchange }: Props = $props();

	const rows = $derived(ruleRows(fields, ruleset));
	const nameOf = (id: string) => characters.find((c) => c.id === id)?.name;

	let open = $state(false);
	let editing = $state<{ key: string; value: unknown }>();

	function add() {
		editing = undefined;
		open = true;
	}

	function edit(row: RuleRow) {
		editing = { key: row.rule.key, value: row.value };
		open = true;
	}
</script>

<PageSection title={t('character-builder.rules')}>
	{#snippet aside()}
		<Button onclick={add} data-testid="add-rule">{t('character-builder.addRule')}</Button>
	{/snippet}
	<ul data-testid="rules">
		{#each rows as row (row.rule.key)}
			<li>
				<div class="text">
					<span class="label">{row.rule.label}</span>
					<span class="value">{summaryOf(row.value, row.rule.field, nameOf)}</span>
				</div>
				<Menu
					label={t('character-builder.ruleMenu', { rule: row.rule.label })}
					items={[
						{
							value: 'edit',
							label: t('character-builder.changeRule'),
							onSelect: () => edit(row)
						},
						{
							value: 'remove',
							label: t('character-builder.removeRule'),
							onSelect: () => onchange(withRule(fields, row.rule.key, undefined))
						}
					]}
				/>
			</li>
		{:else}
			<NoneState as="li" icon="specialRule" text={t('none.rules')} />
		{/each}
	</ul>
</PageSection>

<RuleDialog
	{ruleset}
	bind:open
	{fields}
	{characters}
	{editing}
	onSave={(key, value) => onchange(withRule(fields, key, value))}
/>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	.text {
		display: grid;
		min-width: 0;
	}
	.label {
		font-weight: 600;
	}
	.value {
		color: var(--on-surface-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
