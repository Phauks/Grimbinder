<script lang="ts">
	import { nightSheetOf } from '#lib/core/rules/night/game-sheet.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { isCustomCharacter } from '#lib/core/data/character-type.ts';
	import { appliedEntries, recentDeaths, recentRevivals } from '#lib/core/engine/index.ts';
	import type { DeathCause, SeatId } from '#lib/core/model/index.ts';
	import { afterDawn, dayNumber } from '#lib/core/rules/night/night-order.ts';
	import { notDeclared } from '#lib/core/rules/jinxes/jinxes.ts';
	import { type Night } from '#lib/core/model/overrides.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { gameModeOf } from '#lib/features/modes/game-mode.ts';
	import NightText from '#lib/features/reference/NightText.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import type { DayPort } from './day-port.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { gameHasNights, nightKillerLabel } from '#lib/features/reference/game-words.svelte.ts';

	/** The day's Announcements section: who died or came back, and what to read out (moved from DayPanel). */
	interface Props {
		game: DayPort;
	}

	let { game }: Props = $props();
	const g = $derived(game.game);

	/** Everyone who died since the previous day ended, to announce (Trevor, 2026-10-16). */
	const died = $derived(recentDeaths(game.log, g));
	/** And everyone brought back to life in that night (Trevor, 2026-10-20: L9). */
	const revived = $derived(recentRevivals(game.log, g));

	/**
	 * Announcing a death (Trevor, 2026-10-19: "show the exact statement"): what to say, in
	 * normal text, by seat and name and never by character; then for the Storyteller only,
	 * in italics, the character and the cause.
	 */
	function spokenDeath(seatId: SeatId): string {
		const seat = g.seating.indexOf(seatId) + 1;
		const { playerName } = g.seats[seatId];
		// A game with no nights has no night to die in.
		const said = gameHasNights()
			? playerName
				? t('day.announce.died', { name: slot('player'), seat })
				: t('day.announce.diedUnnamed', { seat })
			: playerName
				? t('day.announce.diedInRound', { name: slot('player'), seat })
				: t('day.announce.diedInRoundUnnamed', { seat });
		return reveals && g.seats[seatId].characterId
			? `${said} ${t('day.announce.revealed', { character: slot('character') })}`
			: said;
	}
	/** The game shows a dead player's character to the town (Werewolf, Mafia; Trevor, 2026-12-17). */
	const reveals = $derived(rulesetOf(g.script).death.reveal === 'character');
	function spokenRevival(seatId: SeatId): string {
		const seat = g.seating.indexOf(seatId) + 1;
		return g.seats[seatId].playerName
			? t('day.announce.revived', { name: slot('player'), seat })
			: t('day.announce.revivedUnnamed', { seat });
	}
	function privateDeath(cause: DeathCause | undefined): string {
		const how =
			cause === undefined
				? t('day.announce.noCause')
				: cause === 'execution'
					? t('day.announce.executed')
					: cause === 'exile'
						? t('day.announce.exiled')
						: cause === 'demon'
							? t('day.announce.demon', { demon: nightKillerLabel() })
							: cause === 'other'
								? t('day.announce.other')
								: t('day.announce.killedBy', { killer: slot('cause') });
		return t('day.announce.private', { character: slot('character'), how });
	}
	/**
	 * A custom character is in play (Trevor, 2026-10-20: L28): the app doesn't know what it
	 * announces, so Announcements says it may be missing some.
	 */
	const customInPlay = $derived(
		g.seating.some((s) => {
			const id = g.seats[s].characterId;
			return g.script.entries.some(
				(e) => e.kind === 'custom' && e.character.id === id && isCustomCharacter(e.character)
			);
		})
	);
	/** A dawn has come (End night), so "Nobody died in the night" means something. */
	const dawned = $derived(
		appliedEntries(game.log).some((e) => e.events.some((ev) => ev.type === 'DayStarted'))
	);
	/** "Nobody died in the night", from the second day on (see the list below). */
	const nobodyDied = $derived(gameHasNights() && died.length === 0 && dawned && dayNumber(g) > 1);
	/**
	 * With "I See Dead People" on, deaths are never announced (World Cup thread, 2026-10-19):
	 * the spoken line says so instead.
	 */
	const privateDeaths = $derived(gameModeOf(g)?.setup.deaths?.kind === 'private');

	// ── What didn't happen: a kill whose Dead token sits on a living player (Trevor) ──

	/**
	 * Announcements as the day begins (Trevor, 2026-10-16): TPI's steps after Dawn for the
	 * night that just ended (the Vizier, the Leviathan), for characters in play, with TPI's
	 * night text. A new day starts when the night ends, so Day 1 follows the first night. Not
	 * one a jinx says isn't declared (the Vizier with the Alsaahir or the Investigator, L115).
	 */
	const announcers = $derived.by(() => {
		const day = dayNumber(g);
		const data = officialData.current;
		if (day === 0 || !data) return [];
		const sheet = nightSheetOf(rulesetOf(g.script), data);
		const night: Night = day === 1 ? 'first' : 'other';
		return afterDawn(sheet, night, game.characters.values()).flatMap((characterId) => {
			const character = game.characters.get(characterId);
			const text =
				night === 'first' ? character?.firstNightReminder : character?.otherNightReminder;
			const seatId = g.seating.find((s) => g.seats[s].characterId === characterId);
			if (notDeclared(g, characterId, game.characters)) return [];
			return character && text && seatId ? [{ character, text, seatId, night }] : [];
		});
	});
</script>

<!-- Every section of the day is a filled band, as the night's (Trevor, 2026-11-17). -->
<Collapsible
	title={t('day.announcements')}
	storageKey="day.announcements"
	count={died.length + revived.length + announcers.length}
>
	{#if customInPlay}
		<p class="custom-note" data-testid="custom-announcements">{t('day.announce.custom')}</p>
	{/if}
	<ul class="reminders" data-testid="announcements">
		{#each died as death (death.seatId)}
			{@const seat = g.seats[death.seatId]}
			<li class="death" data-seat={death.seatId}>
				{#if privateDeaths}
					<span class="dont-announce" data-testid="dont-announce">{t('day.announce.dont')}</span>
				{:else}
					<span class="spoken" data-testid="spoken"
						>{@render spoken(spokenDeath(death.seatId), death.seatId)}</span
					>
				{/if}
				<em class="private" data-testid="storyteller-only"
					><Sentence text={privateDeath(death.cause)}
						>{#snippet fill(name)}{#if name === 'character'}{#if seat.characterId}<CharacterPiece
										template="badge"
										characterId={seat.characterId}
										alignment={seat.alignment}
									/>{:else}{t('day.announce.noCharacter')}{/if}{:else}{@render badge(
									death.cause
								)}{/if}{/snippet}</Sentence
					></em
				>
			</li>
		{/each}
		{#each revived as seatId (seatId)}
			{@const seat = g.seats[seatId]}
			<li class="death" data-seat={seatId} data-testid="revived">
				{#if privateDeaths}
					<span class="dont-announce">{t('day.announce.dont')}</span>
				{:else}
					<span class="spoken">{@render spoken(spokenRevival(seatId), seatId)}</span>
				{/if}
				<em class="private"
					><Sentence
						text={t('day.announce.private', {
							character: slot('character'),
							how: t('day.announce.backToLife')
						})}
						>{#snippet fill()}{#if seat.characterId}<CharacterPiece
									template="badge"
									characterId={seat.characterId}
									alignment={seat.alignment}
								/>{:else}{t('day.announce.noCharacter')}{/if}{/snippet}</Sentence
					></em
				>
			</li>
		{/each}
		<!-- Nobody dies before the first day as a rule, so "Nobody died" is only said from the
		     second day on (Trevor, 2026-11-04); a death the Storyteller marked still shows. -->
		{#if nobodyDied}
			<li class="death"><span class="spoken">{t('day.announce.nobody')}</span></li>
		{/if}
		{#each announcers as a (a.character.id)}
			<li data-character={a.character.id}>
				<!-- The character as the night strip draws it, big icon and name with its ability
				     off (Trevor, 2026-11-04), and what to announce in the row under the band. -->
				<CharacterPiece
					template="name"
					info
					character={a.character}
					alignment={g.seats[a.seatId].alignment}
					playerName={game.seatName(a.seatId)}
				>
					<span class="sentence"
						><NightText text={a.text} character={a.character} night={a.night} /></span
					>
				</CharacterPiece>
			</li>
		{/each}
		{#if died.length === 0 && !nobodyDied && revived.length === 0 && announcers.length === 0}
			<NoneState as="li" icon="day" text={t('none.announcements')} />
		{/if}
	</ul>
</Collapsible>

<!-- What to say aloud, the player's name as their badge. -->
{#snippet spoken(text: string, seatId: SeatId)}<Sentence {text}
		>{#snippet fill(name)}{#if name === 'character'}{@render badge(
					g.seats[seatId].characterId
				)}{:else}<SeatBadge game={game.game} {seatId} />{/if}{/snippet}</Sentence
	>{/snippet}

<!-- A character as a badge; false inside a button, so it does not open the character. -->
{#snippet badge(id: CharacterId | undefined, interactive = true)}{#if id}<CharacterPiece
			template="badge"
			characterId={id}
			character={game.characters.get(id)}
			{interactive}
		/>{/if}{/snippet}

<style>
	.reminders {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.sentence {
		font-family: var(--font-ability);
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	/* The words to say, then the Storyteller's own detail under them in italics. */
	.death {
		display: grid;
		gap: var(--space-1);
	}
	.private {
		color: var(--on-surface-muted);
	}
	/* Only the words are italic; a character's name stays upright (Trevor, 2026-10-19). */
	.private :global(.badge) {
		font-style: normal;
	}
	.custom-note {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
	}
	.dont-announce {
		justify-self: start;
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
	}
</style>
