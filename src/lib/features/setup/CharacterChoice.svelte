<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import JinxPartners from '#lib/features/characters/JinxPartners.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BluffTag from '#lib/features/bluffs/BluffTag.svelte';
	import { isBagDisabled } from '#lib/core/rules/setup/bag-characters.ts';

	interface Props {
		character: Character;
		copies: number;
		/**
		 * Whether more than one copy may be chosen (Village Idiot, Legion, the Pope, or a game
		 * rule): the band then always shows its count between − and + (Trevor, 2026-12-17).
		 */
		duplicates?: boolean;
		/** The other selected characters it is jinxed with, shown by their icons (Trevor, 2026-10-19). */
		jinxedWith?: readonly Character[];
		/** In play though not on the script: marked, still under its own type. */
		offScript?: boolean;
		/** One of the Demon's bluffs (Trevor, 2026-10-18): tagged, not chosen for the bag. */
		bluff?: boolean;
		/** Kept by Random (Trevor, 2026-10-19). */
		locked?: boolean;
		/** Locks or unlocks it; without it there is no lock (Fabled and Loric). */
		onLock?: () => void;
		/**
		 * Adds it to the Demon's bluffs or takes it out (Trevor, 2026-10-22). Without it the row
		 * keeps the button's place empty (Travellers), so the rows line up.
		 */
		onBluff?: () => void;
		/** Why the bluff button can't be used now, e.g. "3 bluffs chosen"; undefined when it can. */
		bluffBlocked?: string;
		/** A short note on the row, e.g. who has it (the late player screen). */
		note?: string;
		/** Chooses it, or takes it and every copy out. */
		onToggle: () => void;
		onAddCopy?: () => void;
		onRemoveCopy?: () => void;
		/**
		 * The icon opens the character's page; off for a game with no page for it (One Night's
		 * cards, which have no wiki).
		 */
		info?: boolean;
		/** Off once the game allows no more copies (One Night's two Werewolves). */
		canAdd?: boolean;
	}

	let {
		character,
		copies,
		duplicates = false,
		jinxedWith = [],
		offScript = false,
		bluff = false,
		locked = false,
		onLock,
		onBluff,
		bluffBlocked,
		note,
		onToggle,
		onAddCopy,
		onRemoveCopy,
		info = true,
		canAdd = true
	}: Props = $props();
	const selected = $derived(copies > 0);
	/** In play, but its own token stays out of the bag (Drunk, Marionette, Lil' Monsta). */
	const outOfBag = $derived(selected && isBagDisabled(character));
	const uid = $props.id();
	/** The lock chooses an unselected character as well as locking it (Trevor, 2026-10-20). */
	function lock() {
		if (!selected) onToggle();
		onLock?.();
	}
	// The accessible name; the row shows the name itself beside its token.
	const label = $derived(
		[character.name, copies > 1 ? `${copies} copies` : undefined, note].filter(Boolean).join(', ')
	);
</script>

<!--
	One selectable character, drawn by the shared CharacterRow's ring look, as the script draws
	it (Trevor, 2026-10-28). Tapping its icon opens its
	character page; tapping the rest chooses it or takes it out, every copy with it. One that
	may have copies shows its count on the band between − and + (Trevor, 2026-12-17: "we have a
	plus, but no minus"), even before it is chosen, so which characters may repeat is plain.
	Every mark has a fixed slot, so selecting never moves anything.
-->
<CharacterPiece
	template="row"
	{character}
	{info}
	pressed={selected}
	dashed={offScript}
	{label}
	{note}
	describedby={bluff ? `${uid}-bluff` : outOfBag ? `${uid}-out` : undefined}
	onclick={onToggle}
>
	{#snippet hidden()}
		{#if bluff}<span id="{uid}-bluff" class="visually-hidden"
				>{selected ? t('setup.bluffInPlay') : t('setup.bluff')}</span
			>{/if}
		{#if outOfBag}<span id="{uid}-out" class="visually-hidden">{t('setup.notInBagLong')}</span>{/if}
	{/snippet}
	{#snippet tags()}
		{#if offScript}<span class="tag">{t('setup.offScript')}</span>{/if}
	{/snippet}
	<!-- Jinx partners and copies take room on the band only when there are any, so the name
	     keeps what it can; they sit at the band's end, so the name never moves. A count shows
	     here only for copies no longer allowed (the Pope taken out); otherwise the − and +
	     show it. -->
	{#snippet marks()}
		{#if jinxedWith.length}<span
				class="jinx"
				data-testid="jinx-partners"
				title={t('setup.jinxedWith', { names: jinxedWith.map((p) => p.name).join(', ') })}
				><JinxPartners partners={jinxedWith} stacked /></span
			>{/if}
		{#if !duplicates && copies > 1}<span class="copies">×{copies}</span>{/if}
		<!--
			A Demon bluff shows a red badge where the check goes (Trevor, 2026-10-18); one also
			chosen for the bag adds a warning, not a lock. The name keeps its line and place:
			at most less of a long name shows.
		-->
		<span class="check"
			>{#if bluff}<BluffTag warn={selected} />{:else if selected}{#if outOfBag}<span
						class="out"
						data-testid="not-in-bag">{t('setup.notInBag')}</span
					>{/if}<Icon name="check" />{/if}</span
		>
	{/snippet}
	{#snippet bandControls()}
		{#if duplicates}
			<button
				type="button"
				class="step"
				aria-label={t('setup.removeOneOf', { name: character.name })}
				title={t('setup.removeOne')}
				disabled={copies === 0}
				data-testid="remove-copy"
				onclick={onRemoveCopy}><Icon name="minus" /></button
			>
			<span class="count" data-testid="copies">{copies}</span>
			<button
				type="button"
				class="step"
				aria-label={t('setup.addAnotherOf', { name: character.name })}
				title={t('setup.addAnother')}
				disabled={!canAdd}
				data-testid="add-copy"
				onclick={onAddCopy}><Icon name="add" /></button
			>
		{/if}
	{/snippet}
	{#snippet controls()}
		<!-- A bluff may also be chosen for the bag: the tag warns, never locks. -->
		{#if onBluff}
			<button
				type="button"
				class="toggle bluff-toggle"
				aria-pressed={bluff}
				aria-label={t('setup.bluffFor', { name: character.name })}
				title={bluffBlocked || t('setup.bluffFor', { name: character.name })}
				disabled={bluffBlocked !== undefined}
				data-testid="bluff-character"
				onclick={onBluff}><Icon name="demon" /></button
			>
		{:else if onLock}
			<span class="toggle-slot" aria-hidden="true"></span>
		{/if}
		<!-- Always in place and usable: on an unselected character it chooses it too. -->
		{#if onLock}
			<button
				type="button"
				class="lock"
				aria-pressed={selected && locked}
				aria-label={t('setup.lockFor', { name: character.name })}
				title={t('setup.lockFor', { name: character.name })}
				data-testid="lock-character"
				onclick={lock}><Icon name="lock" /></button
			>
		{/if}
	{/snippet}
</CharacterPiece>

<style>
	.tag,
	.out {
		padding: 0 0.4em;
		border-radius: var(--radius-full);
		font-family: var(--font-control);
		font-size: 0.7rem;
		font-weight: 600;
		line-height: calc(1.4 * var(--line-spacing));
		white-space: nowrap;
	}
	.tag,
	.out {
		background: var(--surface);
		color: var(--on-surface-muted);
	}
	.copies {
		padding-inline: var(--space-1);
	}
	/*
	 * The check's slot is at least one icon wide; a "Not in bag" or bluff tag widens it to the
	 * left, at the band's end, so only how much of a long name shows can change.
	 */
	.check {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-1);
		min-width: 1.25em;
	}
	.check > :global(svg) {
		width: 1.1em;
		height: 1.1em;
	}
	.lock,
	.toggle,
	.toggle-slot {
		display: grid;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		touch-action: manipulation;
		place-items: center;
		width: var(--tap-target);
		cursor: pointer;
	}
	/* Small, under the band that runs over them (Trevor, 2026-10-28). */
	.lock,
	.toggle {
		--icon-size: 1em;
	}
	/*
	 * Narrow on the band, so a long name keeps what it can; the hit area alone reaches a tap
	 * target each way, so the − and + stay easy to hit on a phone.
	 */
	.step {
		position: relative;
		display: grid;
		place-items: center;
		width: 1.75em;
		height: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		touch-action: manipulation;
		cursor: pointer;
		--icon-size: 1em;
	}
	.step::after {
		content: '';
		position: absolute;
		inset: calc((100% - var(--tap-target)) / 2);
	}
	.step:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.count {
		min-width: 1.5ch;
		font-weight: 700;
		text-align: center;
	}
	.lock,
	.toggle {
		color: var(--on-surface-muted);
		opacity: 0.45;
	}
	.lock[aria-pressed='true'] {
		color: var(--focus);
		opacity: 1;
	}
	.bluff-toggle[aria-pressed='true'] {
		color: var(--evil-text);
		opacity: 1;
	}
	.toggle:disabled {
		opacity: 0.2;
		cursor: default;
	}
	/* The row's hover covers the lock; the lock only brightens (Trevor: one hover). */
	@media (hover: hover) {
		.lock:hover,
		.toggle:hover:not(:disabled) {
			opacity: 1;
		}
	}
</style>
