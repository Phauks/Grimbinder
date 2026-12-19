<script lang="ts">
	import {
		JOIN_RULES_TEMPLATES,
		MAX_JOIN_RULES,
		type JoinRulesTemplate,
		type JoinRulesText
	} from '#lib/core/join-rules/join-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { creditText, templateOptions, templateText } from './join-rules-text.ts';

	/**
	 * Writing the rules people accept to join, or starting from a template (core/join-rules): a
	 * group's Group rules and a public game's listing. Picking a template fills in its words with
	 * the group's or game's name; its credit shows under the field while the rules come from it,
	 * and the line keeps its place when there is none, so nothing moves.
	 */
	let {
		name,
		value = $bindable({ text: '' }),
		rows = 10,
		disabled = false
	}: { name: string; value?: JoinRulesText; rows?: number; disabled?: boolean } = $props();

	const options = $derived(templateOptions());

	function pick(id: string) {
		const template = JOIN_RULES_TEMPLATES.find((x) => x === id);
		value = template ? { text: templateText(template, name), template } : { text: '' };
	}

	function type(text: string) {
		value = value.template ? { text, template: value.template } : { text };
	}

	const credit = $derived(creditText(value));
</script>

<div class="editor">
	<Select
		label={t('join-rules.template')}
		value={(value.template ?? 'none') as JoinRulesTemplate | 'none'}
		{options}
		onChange={pick}
		{disabled}
	/>
	<TextField
		label={t('join-rules.text')}
		multiline
		{rows}
		value={value.text}
		oninput={type}
		maxlength={MAX_JOIN_RULES}
		{disabled}
	/>
	<p class="credit">{credit ?? ''}&nbsp;</p>
</div>

<style>
	.editor {
		display: grid;
		gap: var(--space-3);
	}
	.credit {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
