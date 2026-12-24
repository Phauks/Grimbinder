<script lang="ts" module>
	export interface ScriptFact {
		label: string;
		value: string;
		/** Opens the value on another site, e.g. the script's BotC Scripts page. */
		href?: string;
	}
</script>

<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import type { Snippet } from 'svelte';
	import type { GameData } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { BotcScriptsEntry } from './botcscripts-api.ts';
	import { botcCard } from './botcscripts-cards.ts';
	import ScriptName from './ScriptName.svelte';
	import ScriptRatingRow from './ScriptRatingRow.svelte';
	import { pinnedRow } from '#lib/ui/layout/pinned.ts';

	/**
	 * One script's details beside the list on the Scripts page (Trevor, 2026-10-16: script info
	 * on the right, no modal): the current script, or the row last tapped, with its characters
	 * by type. Nothing is saved until Save is tapped.
	 */
	interface Props {
		/** Shown above the name, e.g. "Current script". */
		heading: string;
		/** The script's own name; '' shows "None". */
		name: string;
		/** The script's logo (`scriptLogo`), before the name as on /play. */
		logo?: string;
		facts: readonly ScriptFact[];
		entries: readonly BotcScriptsEntry[];
		data: GameData | undefined;
		actions?: Snippet;
		/**
		 * The script as players see it (names and abilities), once it has loaded. Until then
		 * the characters are listed as badges by type.
		 */
		sheet?: Snippet;
		/** The Version field's value: a version picker, or "None" (always shown, no reflow). */
		version?: Snippet;
		/** More rows of the main info (`dt`/`dd`), e.g. the script's checks. */
		extra?: Snippet;
		/**
		 * The script whose public rating shows in a Rating row (Trevor, 2026-11-16): its own
		 * name and author, as the script itself gives them. Left out, no Rating row.
		 */
		rated?: { name: string; author?: string };
		/**
		 * Above the heading, e.g. a Back button. The heading, the name and the actions stay
		 * pinned to the top of the scrolling details as its header (Trevor, 2026-10-17; 2026-10-18:
		 * the controls sit in the header of whatever is selected, in Search and the Library).
		 */
		lead?: Snippet;
		/** The heading, name and actions are drawn by what holds these details (the Library's pane). */
		bare?: boolean;
	}

	let {
		heading,
		name,
		logo,
		facts,
		entries,
		data,
		actions,
		sheet,
		version,
		extra,
		rated,
		lead,
		bare = false
	}: Props = $props();

	const card = $derived(data ? botcCard(entries, data) : undefined);
</script>

<!-- The sheet's pinned type headings stop under the pinned header, not over the title
     (pinnedRow), and are filled with the card's colour (Trevor, 2026-11-05: Townsfolk covered
     the name). -->
<div class="details" data-testid="script-details">
	{#if !bare}
		<div class="top pinned" data-testid="script-details-top" {@attach pinnedRow}>
			{@render lead?.()}
			<div class="titles">
				<h2>{heading}</h2>
				<ScriptName {name} {logo} size="title" as="p" testid="script-details-name" />
			</div>
			{#if actions}
				<div class="actions">{@render actions()}</div>
			{/if}
		</div>
	{/if}
	<dl>
		{#each facts as fact (fact.label)}
			<dt>{fact.label}</dt>
			<dd>
				{#if fact.href}
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a href={fact.href} target="_blank" rel="noopener noreferrer">{fact.value}</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{:else}
					{fact.value}
				{/if}
			</dd>
		{/each}
		{#if version}
			<dt>{t('scripts.details.version')}</dt>
			<dd class="version">{@render version()}</dd>
		{/if}
		{@render extra?.()}
		{#if rated}<ScriptRatingRow name={rated.name} author={rated.author} />{/if}
	</dl>
	{#if sheet}
		<div class="sheet" data-testid="script-sheet">{@render sheet()}</div>
	{:else}
		<div class="groups" data-testid="script-characters">
			{#each card?.groups ?? [] as group (group.type ?? 'unknown')}
				<section>
					<h3>
						{group.type ? typePlural(group.type) : t('scripts.botc.unknownType')}
						<span class="count"><CountBadge count={group.characters.length} /></span>
					</h3>
					<p class="badges">
						{#each group.characters as c (c.id)}
							{#if c.official}
								<CharacterPiece template="badge" characterId={c.official.id} />
							{:else}
								<span class="homebrew">{c.name}</span>
							{/if}
						{/each}
					</p>
				</section>
			{:else}
				<NoneState icon="yourCharacter" text={t('none.characters')} />
			{/each}
		</div>
	{/if}
</div>

<style>
	.details {
		--pin-background: var(--card-background);
		display: grid;
		gap: var(--space-2);
		align-content: start;
		min-width: 0;
	}
	.top {
		display: grid;
		gap: var(--space-2);
	}
	/* Pinned over the scrolling details; it covers their top padding, so nothing shows above it. */
	.top.pinned {
		position: sticky;
		top: calc(-1 * var(--pinned-inset, 0rem));
		/* Above the sheet's pinned type headings as one leaves its section. */
		z-index: var(--z-pinned-bar);
		margin-top: calc(
			-1 * var(--pinned-inset, 0rem)
		); /* overlap-ok: gives back the padding the pinned header covers */
		padding-top: var(--pinned-inset, 0);
		padding-bottom: var(--space-2);
		border-bottom: var(--card-border);
		background: var(--card-background);
	}
	.titles {
		display: grid;
		gap: var(--space-2);
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	/* The picker on its own line and "Newer" under it, so neither squeezes the other. */
	.version {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		justify-items: start;
		gap: var(--space-1);
	}
	dd a {
		min-height: auto;
		color: inherit;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: var(--space-2);
	}
	.sheet {
		margin-top: var(--space-2);
		min-width: 0;
	}
	.groups {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1rem;
	}
	.count {
		display: inline-flex;
		font-size: 0.8em;
	}
	.badges {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		align-items: center;
	}
	.homebrew {
		padding: 0 var(--space-1);
		border: var(--card-border);
		border-radius: var(--radius-sm);
	}
</style>
