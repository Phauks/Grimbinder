<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';

	/**
	 * The reminder in hand (Trevor, 2026-10-30): a tapped token from the Storyteller's bank or a
	 * player's bin, waiting for the seat tapped next. Centred over the foot of what holds it
	 * (`--hand-bottom` above it), the token, its ✎ (an `edit` row) as a button of its own
	 * (Trevor, 2026-11-10, option B: one tap, not ⋯ and a row), a ⋯ for the other rows
	 * (Duplicate, then Remove or Delete last; Trevor, 2026-11-10: the trash moved into ⋯), and
	 * × to put it down. No words: the token says what is held.
	 */
	interface MenuItem {
		value: string;
		label: string;
		disabled?: boolean;
		onSelect: () => void;
	}

	interface Props {
		/** The held token, drawn as the board draws it. */
		token: Snippet;
		/** Beside the token: a # token's number, picked there (plan M48). */
		extra?: Snippet;
		/** Its ⋯ rows; none, no ⋯. */
		actions?: MenuItem[];
		/** Its ⋯ open (a right-click on the token opens it too). */
		menuOpen?: boolean;
		/** A tap on the token: its own dialog (Trevor, 2026-10-30: not a ⋯ row). */
		onAbout?: () => void;
		onPutDown: () => void;
		/** Its × label; a player to pick (BoardPickPill) cancels rather than puts down. */
		putDownLabel?: string;
	}

	let {
		token,
		extra,
		actions = [],
		menuOpen = $bindable(false),
		onAbout,
		onPutDown,
		putDownLabel = t('common.putDown')
	}: Props = $props();

	const edit = $derived(actions.find((a) => a.value === 'edit'));
	const isTrash = (a: MenuItem) => a.value === 'remove' || a.value === 'delete';
	// Removing or deleting last, after Duplicate.
	const more = $derived([
		...actions.filter((a) => a !== edit && !isTrash(a)),
		...actions.filter(isTrash)
	]);
</script>

<div class="in-hand" data-leather role="status" data-testid="reminder-in-hand">
	{#if onAbout}<button
			type="button"
			class="token"
			aria-label={t('common.aboutReminder')}
			onclick={onAbout}>{@render token()}</button
		>{:else}<span class="token">{@render token()}</span>{/if}
	{@render extra?.()}
	{#if edit}<IconButton
			icon="edit"
			label={edit.label}
			disabled={edit.disabled}
			onclick={edit.onSelect}
		/>{/if}
	{#if more.length > 0}
		<Menu
			label={t('common.moreReminderActions')}
			items={more}
			placement="top"
			bind:open={menuOpen}
		/>
	{/if}
	<IconButton icon="close" label={putDownLabel} onclick={onPutDown} />
</div>

<style>
	.in-hand {
		position: absolute;
		left: 50%;
		bottom: var(--hand-bottom, var(--space-2));
		z-index: var(--z-held);
		translate: -50% 0;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1);
		padding-inline-start: var(--space-2);
		--leather-colour: var(--leather-strap);
		border-radius: calc(0.6 * var(--u));
		white-space: nowrap;
	}
	/* Room for the label band under the token, which is wider than it. */
	.token {
		border: 0;
		background: none;
		color: inherit;
		cursor: pointer;
		touch-action: manipulation;
		display: grid;
		place-items: center;
		padding: 0 var(--space-2) calc(0.375 * var(--u));
	}
</style>
