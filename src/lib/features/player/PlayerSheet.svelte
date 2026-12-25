<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import { sheetStyle } from '#lib/ui/themes/sheet-backgrounds.ts';
	import PlayerNightOrder from './PlayerNightOrder.svelte';
	import { gameSheetCharacters, playerNight } from './player-script.ts';
	import { playerSettings } from './player-settings.svelte.ts';
	import HowToWin from '#lib/features/modes/HowToWin.svelte';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import ScriptCopy from './ScriptCopy.svelte';
	import type { TravellerInPlay } from './travellers-in-play.ts';

	/**
	 * The players' Script or Night, as one sheet wherever it shows: a tab of the script page
	 * (PlayerScriptTabs) or a view of the game screen's pane (PlayerPane).
	 */
	interface Props {
		view: 'script' | 'night';
		script: LoadedScript;
		/** Seats at the table; highlights that column of the Players breakdown. */
		players?: number;
		/** Characters on seats, in a game: Travellers start closed when none plays. */
		inPlay?: readonly string[];
		/** Travellers the town knows are in play, with their players. */
		travellers?: readonly TravellerInPlay[];
		/** The game mode and special rules, listed under Jinxes. */
		rules?: readonly PublicRule[];
		/** The Fabled and Loric in play, announced to the town. */
		ruleCharacters?: readonly string[];
	}

	let { view, script, players, inPlay, travellers, rules, ruleCharacters }: Props = $props();

	/** The mode's and special rules' own ways to win, beside the game's. */
	const modeWins = $derived(
		(rules ?? []).flatMap(({ name, win }) => (win ? [{ name, text: win }] : []))
	);

	$effect(() => {
		if (!officialData.current) void loadOfficialData();
	});
	const data = $derived(officialData.current);
	/**
	 * In a game, only the Travellers in play have night steps, as the Script lists only them
	 * (Trevor, 2026-11-12: Elven Court's Barista and Gremlin showed though no one played them).
	 */
	const nights = $derived.by(() => {
		if (!data || view !== 'night') return [];
		const characters = gameSheetCharacters(script.characters, data.byId, inPlay, travellers);
		return (['first', 'other'] as const).map((n) => playerNight(script, data, n, characters));
	});
</script>

{#if view === 'script'}
	<div class="bleed">
		<ScriptCopy
			{script}
			{players}
			{inPlay}
			{travellers}
			{rules}
			{ruleCharacters}
			byline={false}
			backgroundChoice={false}
		>
			<!-- New players had nowhere to see how to win (Trevor, 2026-12-23). -->
			{#snippet lead()}<HowToWin {script} ruleset={rulesetOf(script)} {modeWins} />{/snippet}
		</ScriptCopy>
	</div>
{:else}
	<!-- The night order takes the same light background as the script (Trevor, 2026-10-23: "Sun
	     and Moon should affect night order as well"). -->
	<div
		class="sheet"
		class:painted={playerSettings.current.sheetBackground !== 'theme'}
		style={sheetStyle(playerSettings.current.sheetBackground)}
		data-testid="night-sheet"
	>
		{#if data}<PlayerNightOrder {nights} />{:else}<p class="muted">{t('player.loading')}</p>{/if}
	</div>
{/if}

<style>
	/* Padded either way, as ScriptCopy is, so the light background moves nothing. */
	.sheet {
		padding: var(--sheet-top, var(--space-3)) var(--space-3) var(--space-3);
		border-radius: var(--radius-md);
	}
	/* The sheets' padding reaches out into the gutter round them (--sheet-bleed), so their words
	   line up with the tabs' edge rather than sitting inset from it (Trevor, 2026-10-27: "Player
	   view feels slightly constrained"). Only sideways: a sheet pulled up over the row above it
	   covered the bottom of the Game over row (Trevor, 2026-11-06: "stuff being covered up"). */
	.sheet,
	.bleed {
		margin-inline: calc(-1 * var(--sheet-bleed, var(--space-3)));
	}
	/* The colours themselves are the chosen background's (themes/sheet-backgrounds.ts), set on the element. */
	.painted {
		background: var(--surface);
		color: var(--on-surface);
		/* Pinned headings in the paper's colour, not the page's. */
		--pin-background: var(--surface);
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
