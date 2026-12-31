<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from './Dialog.svelte';
	import ModalActions from './ModalActions.svelte';
	import TextField from './TextField.svelte';

	/**
	 * Every confirmation (Trevor, 2026-10-16): the question, what changes, then Cancel and
	 * Confirm (ModalActions). The action button always says Confirm; destructive ones are red. The lint
	 * `grim/confirm-dialog` sends every `role="alertdialog"` here.
	 */
	interface Props {
		open?: boolean;
		title: string;
		/** Replaces the title's text, e.g. with a character badge. */
		heading?: Snippet;
		description?: string;
		/** Deletes or removes something: Confirm is red. */
		danger?: boolean;
		/** Confirm can't be pressed yet (a request is running). */
		disabled?: boolean;
		/** Icon buttons in the header, before Close (an aid prompt's ⋯). */
		headActions?: Snippet;
		/** False hides the ✕, where Cancel is the only way back (the leave dialog). */
		closeButton?: boolean;
		/** Only its two buttons close it, where Cancel does something too: no ✕, Escape or press outside. */
		mustAnswer?: boolean;
		/** The board behind stays sharp, to check before answering (Dialog). */
		boardInView?: boolean;
		/** What happens, shown above the buttons. */
		children?: Snippet;
		/**
		 * What must be typed before Confirm can be pressed, for what can't be undone (Trevor,
		 * 2026-12-18: "To delete a workshop item, have people type out the name of the item").
		 * Case and spaces around it don't matter.
		 */
		confirmPhrase?: string;
		/** Runs on Confirm; the dialog closes first. */
		onConfirm: () => void;
		/** Runs on Cancel, after the dialog closes. */
		onCancel?: () => void;
	}

	let {
		open = $bindable(false),
		title,
		heading,
		description,
		danger = false,
		disabled = false,
		headActions,
		closeButton = true,
		mustAnswer = false,
		boardInView = false,
		confirmPhrase,
		children,
		onConfirm,
		onCancel
	}: Props = $props();

	let typed = $state('');
	$effect(() => {
		if (open) typed = '';
	});
	const phraseTyped = $derived(
		confirmPhrase === undefined ||
			(confirmPhrase.trim() !== '' &&
				typed.trim().toLowerCase() === confirmPhrase.trim().toLowerCase())
	);

	function confirm(): void {
		open = false;
		onConfirm();
	}
</script>

<Dialog
	bind:open
	{title}
	{heading}
	{description}
	{headActions}
	closeButton={closeButton && !mustAnswer}
	beforeClose={() => !mustAnswer}
	{boardInView}
	role="alertdialog"
>
	{@render children?.()}
	{#if confirmPhrase !== undefined}
		<!-- The phrase on its own line, in plain text: field labels are set in capitals. -->
		<p class="phrase-intro">{t('common.typeBelow')}</p>
		<p class="phrase" data-testid="confirm-phrase">{confirmPhrase}</p>
		<TextField
			plain
			hideLabel
			label={t('common.typeToConfirm', { phrase: confirmPhrase })}
			bind:value={typed}
			autocomplete="off"
			spellcheck={false}
			{disabled}
			oncommit={() => {
				if (disabled || !phraseTyped) return false;
				confirm();
			}}
		/>
	{/if}
	{#snippet actions()}
		<ModalActions
			{danger}
			disabled={disabled || !phraseTyped}
			onCancel={() => {
				open = false;
				onCancel?.();
			}}
			onConfirm={confirm}
		/>
	{/snippet}
</Dialog>

<style>
	.phrase-intro {
		margin: var(--space-2) 0 0;
	}
	.phrase {
		margin: 0 0 var(--space-2);
		font-weight: bold;
		overflow-wrap: anywhere;
	}
</style>
