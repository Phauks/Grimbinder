<script lang="ts">
	import { onMount } from 'svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { scriptLogo } from '#lib/core/data/script-logo.ts';
	import ResumeGameRow from '#lib/features/room/ResumeGameRow.svelte';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { localTownVisits, type LocalTownVisit } from './local-town-visits.svelte.ts';
	import { tablePlays, type TablePlay } from '#lib/features/history/table-plays.ts';
	import type { PlayersOnlyGame } from './players-only-games.svelte.ts';

	/**
	 * Join game's Players only (plan M55, Trevor 2026-11-05: "they should also show up
	 * differently in the resume game area"): each town this phone keeps with no Storyteller,
	 * newest first, with its seats and deaths. A tap opens its Grim tab again. Games played
	 * without a board that are still going on this device (word games, Before Sunup, the election
	 * games) are here too, with their players (Trevor, 2026-12-18, from the Clocktower-only
	 * audit): a tap opens the game's own screen.
	 */
	const lastSeen = $derived(
		new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium', timeStyle: 'short' })
	);

	/** Home shows this list too, so what reads the towns downloads only on a device with one. */
	let towns = $state.raw<typeof import('./players-only-games.svelte.ts')>();
	onMount(async () => {
		if (!localTownVisits().length) return;
		towns = await import('./players-only-games.svelte.ts');
		await towns.readPlayersOnlyGames();
	});
	/** Each town with seats whose script this phone can still load. */
	const games = $derived(towns?.playersOnlyGames() ?? []);
	const key = (visit: LocalTownVisit) => visit.key;
	type Play = TablePlay & { name?: string; href?: string };
	/**
	 * Read once, as Join game opens: these change only on the games' own screens. Each has its row
	 * from the start, and its name once the app's games are here, so nothing moves.
	 */
	let plays = $state.raw<readonly Play[]>(tablePlays());
	onMount(async () => {
		if (!plays.length) return;
		const { tablePlayRow } = await import('#lib/features/history/table-play-links.ts');
		plays = plays.flatMap((play) => {
			const row = tablePlayRow(play);
			return row ? [{ ...play, ...row }] : [];
		});
	});
	async function open(game: PlayersOnlyGame) {
		const { openPlayersOnly } = await import('./open-players-only.ts');
		await openPlayersOnly(game.script, game.source);
	}
	type Row = { at: number; town: PlayersOnlyGame } | { at: number; play: Play };
	const rows = $derived<Row[]>(
		[
			...games.map((town) => ({ at: town.visit.at, town })),
			...plays.map((play) => ({ at: play.at, play }))
		].sort((a, b) => b.at - a.at)
	);
</script>

<!-- Opens and closes from its heading, as As player and As Storyteller do. -->
<PageSection
	title={t('player.local.title')}
	collapsible
	storageKey="continue.players-only"
	count={rows.length}
>
	{#if rows.length === 0}
		<NoneState icon="grimoire" text={t('none.games')} />
	{:else}
		<ul class="games" data-testid="players-only-games">
			{#each rows as row ('town' in row ? key(row.town.visit) : `table:${row.play.game}`)}
				<li>
					{#if 'town' in row}
						{@const game = row.town}
						<ResumeGameRow
							name={game.script.name}
							logo={scriptLogo(game.script)}
							line={towns?.playersOnlyLine(game.seats, game.dead) ?? ''}
							when={lastSeen.format(game.visit.at)}
							onclick={() => void open(game)}
						/>
					{:else}
						<ResumeGameRow
							name={row.play.name}
							empty="&nbsp;"
							line={t('common.players', { count: row.play.players })}
							when={lastSeen.format(row.play.at)}
							href={row.play.href}
						/>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</PageSection>

<style>
	.games {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
