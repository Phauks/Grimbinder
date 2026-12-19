<script lang="ts">
	import type { JoinRules, JoinRulesText } from '#lib/core/join-rules/join-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import JoinRulesEditor from './JoinRulesEditor.svelte';

	/**
	 * A group owner's rules (core/join-rules), from the group page's pencil: a template or their
	 * own words. Saved empty, the group has none and asking to join needs nothing to accept.
	 */
	interface Props {
		open?: boolean;
		title: string;
		/** The group's name, for the templates. */
		name: string;
		rules: JoinRules | undefined;
		busy?: boolean;
		onSave: (rules: JoinRulesText | null) => void;
	}

	let { open = $bindable(false), title, name, rules, busy = false, onSave }: Props = $props();

	let value = $state<JoinRulesText>({ text: '' });
	$effect(() => {
		if (!open) return;
		value = rules
			? rules.template
				? { text: rules.text, template: rules.template }
				: { text: rules.text }
			: { text: '' };
	});

	function save() {
		const text = value.text.trim();
		onSave(text ? { ...value, text } : null);
	}
</script>

<BottomSheet bind:open {title} description={name} wide>
	<div class="body" data-testid="edit-rules">
		<JoinRulesEditor {name} bind:value rows={14} />
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={busy}
			confirmLabel={t('common.save')}
			confirmIcon="save"
		/>
	</div>
</BottomSheet>

<style>
	.body {
		display: grid;
		gap: var(--space-4);
	}
</style>
