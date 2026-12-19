import {
	CREDITED_TEMPLATES,
	JOIN_RULES_TEMPLATES,
	type JoinRules,
	type JoinRulesTemplate,
	type JoinRulesText
} from '#lib/core/join-rules/join-rules.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** A template's words, with the group's or game's name filled in. */
export function templateText(template: JoinRulesTemplate, name: string): string {
	return t(`join-rules.text.${template}`, { name });
}

/** The credit a template's source asks for, kept under rules that come from it. */
export function creditText(rules: JoinRulesText | undefined): string | undefined {
	const template = rules?.template;
	return template && CREDITED_TEMPLATES.includes(template)
		? t(`join-rules.credit.${template as 'short' | 'table' | 'harassment'}`)
		: undefined;
}

/** The template drop-down: None, then each template by name. */
export function templateOptions(): { value: JoinRulesTemplate | 'none'; label: string }[] {
	return [
		{ value: 'none', label: t('common.none') },
		...JOIN_RULES_TEMPLATES.map((id) => ({ value: id, label: t(`join-rules.template.${id}`) }))
	];
}

/** "Updated 12 Dec", in the app's language. */
export function updatedText(rules: JoinRules): string {
	return t('join-rules.updated', {
		date: intl.date(rules.at, { day: 'numeric', month: 'short' })
	});
}
