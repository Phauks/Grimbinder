<script lang="ts">
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import JoinRulesView from './JoinRulesView.svelte';

	/**
	 * The rules to accept before joining (Trevor picked A, 2026-12-19: a Rules sheet at the
	 * moment of joining): a sheet on a phone, a centred panel on a laptop, the same for asking to
	 * join a group, joining a public game and joining a listed room by its code. Cancel keeps the
	 * person out; Accept runs `onAccept` with the rules, whose time the server checks.
	 */
	interface Props {
		open?: boolean;
		/** The group's or game's name. */
		name: string;
		rules: JoinRules | undefined;
		/** Asking to join a group, which its owner answers, or joining a game. */
		ask?: boolean;
		busy?: boolean;
		/** Accept's own words, for what isn't joined (the forum). */
		acceptLabel?: string;
		/** Left out to only read them: accepted before. */
		onAccept?: (rules: JoinRules) => void;
	}

	let {
		open = $bindable(false),
		name,
		rules,
		ask = false,
		busy = false,
		acceptLabel,
		onAccept
	}: Props = $props();
</script>

<BottomSheet bind:open title={t('join-rules.title')} description={name}>
	<div class="body" data-testid="accept-rules">
		{#if rules}<JoinRulesView {rules} />{/if}
		{#if onAccept}
			<ModalActions
				onCancel={() => (open = false)}
				onConfirm={() => rules && onAccept(rules)}
				disabled={!rules || busy}
				confirmLabel={acceptLabel ?? t(ask ? 'join-rules.acceptAsk' : 'join-rules.accept')}
				confirmIcon="check"
			/>
		{/if}
	</div>
</BottomSheet>

<style>
	.body {
		display: grid;
		gap: var(--space-4);
	}
</style>
