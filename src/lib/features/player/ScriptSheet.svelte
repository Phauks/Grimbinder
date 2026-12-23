<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import InfoTokenText from '#lib/features/info-tokens/InfoTokenText.svelte';
	import type { TypeTone } from '#lib/core/data/character-type.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import type { ScriptJinx } from '#lib/core/rules/jinxes/jinxes.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import JinxMark from '#lib/features/characters/JinxMark.svelte';
	import JinxNote from '#lib/features/characters/JinxNote.svelte';
	import GlossaryText from '#lib/features/glossary/GlossaryText.svelte';
	import {
		gameJoinsType,
		gameTypeTone,
		shownType,
		typeJoinsGame,
		typePlural
	} from '#lib/features/reference/game-words.svelte.ts';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import type { Snippet } from 'svelte';
	import PlayerCounts from './PlayerCounts.svelte';
	import { scriptMaxPlayers } from '#lib/core/rules/setup/teensyville.ts';
	import { groupByType } from './player-script.ts';
	import type { SheetDensity } from './player-settings.svelte.ts';
	import type { TravellerInPlay } from './travellers-in-play.ts';

	interface Props {
		/** What the sheet lists: the script's characters plus recommended Travellers. */
		characters: readonly Character[];
		jinxes: readonly ScriptJinx[];
		/**
		 * Players at the table, when known (the board): that column of the breakdown starts
		 * highlighted. Without it (/play) the reader's own choice is remembered on the device.
		 */
		players?: number;
		/** Printing: every section shown with a plain heading, none can be closed. */
		flat?: boolean;
		/**
		 * Characters on seats, in a game (the board). Travellers then start closed while none is
		 * in play, and open when one comes into play (Trevor, 2026-10-18). Jinxes stay open
		 * whatever is in play: every player learns every jinx on the script, even with no jinxed
		 * character in play, so which ones are in play stays hidden (wiki, Djinn).
		 */
		inPlay?: readonly string[];
		/** Travellers the town knows are in play: each shows who plays it (Trevor, 2026-10-19). */
		travellers?: readonly TravellerInPlay[];
		/**
		 * The script's recommended Travellers: each Traveller row says on its band whether it is
		 * one (Trevor, 2026-11-02, as Not in play and Bluff are marked).
		 */
		recommended?: ReadonlySet<string>;
		/** False leaves the Jinxes section out (a printed sheet without them); none on the script leaves it out too. */
		showJinxes?: boolean;
		/** The game mode and special rules, in their own section under Jinxes; none, none shown. */
		rules?: readonly PublicRule[];
		/** The Fabled and Loric in play, in a game: their setup change shows in the Players counts. */
		ruleCharacters?: readonly Character[];
		/** False leaves the Players breakdown out (New game's preview, beside its own table). */
		showBreakdown?: boolean;
		/** Printing picks whatever fits one page; on screen it is always Normal. */
		density?: SheetDensity;
		/**
		 * What the script is about (`ScriptMeta.description`), as a section above the characters
		 * (Trevor, 2026-12-13, picked B). Left out, or blank, no section; never printed.
		 */
		description?: string;
	}

	let {
		characters,
		jinxes,
		players,
		flat = false,
		inPlay,
		travellers,
		recommended,
		showJinxes = true,
		rules = [],
		ruleCharacters = [],
		showBreakdown = true,
		density: fixed,
		description = ''
	}: Props = $props();
	const playing = $derived(
		inPlay || travellers
			? new Set([...(inPlay ?? []), ...(travellers ?? []).map((p) => p.characterId)])
			: undefined
	);
	const playersOf = (id: string) =>
		(travellers ?? [])
			.filter((p) => p.characterId === id)
			.map((p) => p.playerName ?? t('common.seat', { number: p.seatNumber }));
	const density = $derived(fixed ?? 'normal');
	// In a game the Travellers section stays, with None, until one comes into play.
	const groups = $derived(
		groupByType(characters, playing ? gameJoinsType() : undefined, shownType)
	);
	const travellerNote = (c: Character) =>
		typeJoinsGame(c.type) && recommended
			? t(recommended.has(c.id) ? 'player.recommended' : 'player.notRecommended')
			: undefined;
	const names = $derived(characters.map((c) => c.name));
	const byId = $derived(new Map(characters.map((c) => [c.id, c])));
	// Each character's jinxes, for the small icons beside its name (Trevor approved, 2026-10-16).
	const jinxesOf = $derived.by(() => {
		const byCharacter: Record<string, ScriptJinx[]> = {};
		for (const j of jinxes) for (const id of j.characters) (byCharacter[id] ??= []).push(j);
		return byCharacter;
	});
</script>

<!-- On screen a character is its icon in a ring of its alignment's colour, with a band of
     that colour carrying its name out of the ring's top and the ability under the band (Trevor,
     2026-10-28: the icons were "kind of hidden"; he picked the ring over a solid disc), on screen
     and on paper. It is the shared CharacterRow's ring look. -->
{#snippet ringRow(c: Character)}
	{@const own = jinxesOf[c.id]}
	{@const who = playersOf(c.id)}
	<li class="character" data-character={c.id}>
		<CharacterPiece template="row" character={c} info note={travellerNote(c)}>
			{#snippet tags()}
				{#if own}<JinxMark characterId={c.id} jinxes={own} characters={byId} />{/if}
				{#if who.length}<span class="in-play" data-testid="traveller-in-play"
						>{t('player.travellerInPlay', { names: who.join(', ') })}</span
					>{/if}
			{/snippet}
			{#snippet abilityText()}<AbilityText text={c.ability} {names} />{/snippet}
		</CharacterPiece>
	</li>
{/snippet}

{#snippet jinxItem(jinx: ScriptJinx)}
	<li class="jinx"><JinxNote {jinx} characters={byId} /></li>
{/snippet}

<!-- On screen every section closes from its header (Trevor); in print each is a plain heading. -->
{#snippet section(
	title: string,
	key: string,
	body: Snippet,
	tone?: TypeTone,
	empty = false,
	count?: number,
	band: 'outline' | 'fill' = 'outline'
)}
	{#if flat}
		<section>
			<h2 data-type-band={tone}>{title}</h2>
			{@render body()}
		</section>
	{:else}
		<Collapsible {title} storageKey={key} {tone} band={tone ? undefined : band} {empty} {count}
			>{@render body()}</Collapsible
		>
	{/if}
{/snippet}

{#snippet sections()}
	{#snippet about()}<p class="description" data-testid="sheet-description">
			<InfoTokenText text={description.trim()} />
		</p>{/snippet}
	<!-- No description, no section, as with Jinxes. -->
	{#if !flat && description.trim()}{@render section(
			t('player.description'),
			'play:description',
			about
		)}{/if}
	{#each groups as group (group.type)}
		{#snippet list()}
			{#if group.characters.length}
				<ul>
					{#each group.characters as c (c.id)}{@render ringRow(c)}{/each}
				</ul>
			{:else}
				<NoneState testid="no-travellers" icon="traveller" text={t('none.travellers')} />
			{/if}
		{/snippet}
		{@render section(
			typePlural(group.type),
			`play:${group.type}`,
			list,
			gameTypeTone(group.type),
			typeJoinsGame(group.type) && !!playing && !group.characters.some((c) => playing.has(c.id)),
			group.characters.length
		)}
	{/each}

	{#snippet jinxList()}
		<ul>
			{#each jinxes as jinx (jinx.characters.join('+'))}{@render jinxItem(jinx)}{/each}
		</ul>
	{/snippet}
	<!-- No jinxes, no section, as with Fabled and Loric (Trevor, 2026-11-03). Never closed for
	     having no jinxed pair in play: that would tell players which characters are in play. -->
	{#if showJinxes && jinxes.length}{@render section(
			t('player.jinxes'),
			'play:jinxes',
			jinxList,
			undefined,
			false,
			jinxes.length
		)}{/if}

	{#snippet ruleList()}
		<ul>
			{#each rules as rule (rule.id)}
				<li class="rule" data-testid="sheet-rule">
					<span class="rule-name">{rule.name}</span>
					{#if rule.text}<p class="ability"><GlossaryText text={rule.text} {names} /></p>{/if}
				</li>
			{/each}
		</ul>
	{/snippet}
	{#if rules.length}{@render section(
			t('player.modeAndRules'),
			'play:rules',
			ruleList,
			undefined,
			false,
			rules.length
		)}{/if}

	{#if !flat && showBreakdown}
		{#snippet breakdown()}<PlayerCounts
				{players}
				maxPlayers={scriptMaxPlayers(characters)}
				travellers={(travellers ?? []).flatMap((p) => byId.get(p.characterId) ?? [])}
				{ruleCharacters}
			/>{/snippet}
		{@render section(
			t('player.breakdown'),
			'play:breakdown',
			breakdown,
			undefined,
			false,
			undefined,
			'fill'
		)}
	{/if}
{/snippet}

<!-- On screen the sections stack with the app's one line between them (SectionStack). -->
<div class="sheet" data-density={density}>
	{#if flat}{@render sections()}{:else}<SectionStack>{@render sections()}</SectionStack>{/if}
</div>

<style>
	.sheet {
		display: grid;
		/* minmax(0, …) lets the wide Players table scroll inside its section on phones. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	/* In print, a line across the whole sheet where one character type gives way to the next
	   (Trevor, 2026-10-23: "a line that covers the screen to show the delineation"); on screen
	   SectionStack draws it. */
	.sheet > :global(section + section) {
		padding-top: var(--space-3);
		border-top: var(--card-border);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(20 * var(--u))), 1fr));
		gap: var(--space-2) var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.character,
	.rule {
		display: grid;
		justify-items: start;
		gap: calc(0.125 * var(--u));
		align-content: start;
	}
	/* The author's own lines and blank lines stay as typed. */
	.description {
		margin: 0;
		padding-left: var(--space-1);
		font-family: var(--font-ability);
		line-height: calc(1.35 * var(--line-spacing));
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.ability {
		margin: 0;
		padding-left: var(--space-1);
		font-family: var(--font-ability);
		line-height: calc(1.35 * var(--line-spacing));
	}
	/* A rule has no badge: its name at the badge's height keeps the rows even. */
	.rule-name {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
		font-family: var(--font-control);
		font-weight: 600;
	}
	.in-play {
		padding: 0 0.5em;
		border-radius: var(--radius-full);
		background: var(--traveller-text);
		color: var(--surface);
		font-family: var(--font-control);
		font-size: 0.75rem;
		font-weight: 600;
	}
	/* A faint line under each jinx, as in the Reference's lists (Trevor, 2026-10-18). */
	.jinx {
		padding-bottom: var(--space-2);
		border-bottom: var(--card-border);
	}
	section h2 {
		margin: 0 0 var(--space-2);
		font-size: 1.1rem;
		color: var(--heading);
	}
	/* Each type's heading is a band in its tokens' colour, as on screen (Trevor, 2026-10-31;
	   colours in base.css), kept when printed like the rows' name bands. */
	h2[data-type-band] {
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-full);
		background: var(--type-band);
		color: var(--on-type-band);
		print-color-adjust: exact;
		-webkit-print-color-adjust: exact;
	}

	/* Compact: name and ability side by side, more per row (Trevor approved, 2026-10-16). */
	[data-density='compact'],
	[data-density='super'] {
		gap: var(--space-3);
	}
	[data-density='compact'] ul {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(24 * var(--u))), 1fr));
		gap: var(--space-1) var(--space-3);
	}
	[data-density='compact'] .ability,
	[data-density='compact'] :global(.jinx-note .jinx-text) {
		font-size: 0.9rem;
		line-height: calc(1.25 * var(--line-spacing));
		padding-left: 0;
	}
	/* Super-compact: smaller text, tighter rows, so a long script fits a phone or a page. */
	[data-density='super'] {
		font-size: 0.85rem;
	}
	[data-density='super'] ul {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(22 * var(--u))), 1fr));
		gap: calc(0.25 * var(--u)) var(--space-2);
	}
	[data-density='super'] .ability,
	[data-density='super'] :global(.jinx-note .jinx-text) {
		font-size: 0.8rem;
		line-height: 1.15;
		padding-left: 0;
	}
	/* Printed compact sheets: smaller rings, so more fits a page. */
	[data-density='compact'] .character {
		--character-ring: 3.4em;
	}
	[data-density='super'] .character {
		--character-ring: 2.8em;
	}
</style>
