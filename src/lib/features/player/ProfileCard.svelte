<script lang="ts">
	import { avatarCharacter, type AvatarId } from '#lib/core/avatars/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { seatFrame, type FrameId } from '#lib/core/frames/index.ts';
	import type { ShownFlags } from '#lib/core/profile/flags.ts';
	import type { ProfileLink } from '#lib/core/profile/links.ts';
	import type { ProfileWords } from '#lib/core/profile/index.ts';
	import AchievementMedallion from '#lib/features/achievements/AchievementMedallion.svelte';
	import { setCharacters } from '#lib/features/achievements/set-characters.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ProfileLinks from './ProfileLinks.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';

	/**
	 * What a person shows about themselves, in a game (PlayerProfileDialog) and on their profile
	 * page: their avatar in their laurel beside their tag-line, then a row for each thing they
	 * have (the achievements they show, 2026-12-18), and nothing for what they don't (Trevor,
	 * 2026-11-01: "I don't see any benefit to showing Laurel None"; the laurel shows itself).
	 * Their name and pronouns are in the heading over it.
	 */
	interface Props {
		name: PlayerName;
		avatar: AvatarId;
		picture?: string;
		frame?: FrameId;
		flags?: ShownFlags;
		words?: ProfileWords;
		/** Their pages on other sites: on their profile page only, never in a game. */
		links?: readonly ProfileLink[];
	}

	let { name, avatar, picture, frame, flags, words, links }: Props = $props();

	const token = $derived(avatarCharacter(avatar));
	const character = $derived(token ? officialData.current?.byId.get(token) : undefined);
	$effect(() => {
		if (token) void loadOfficialData();
	});

	let roomWidth = $state(0);
	let screenHeight = $state(0);
	const discSize = $derived(Math.max(0, Math.min(roomWidth * 0.4, screenHeight * 0.25)));
</script>

<svelte:window bind:innerHeight={screenHeight} />

<div class="profile" data-testid="player-profile">
	<div class="card" bind:clientWidth={roomWidth}>
		<!-- Room for the laurel, drawn past the token's edge. -->
		<div class="disc">
			{#if discSize}<SeatDisc
					size={discSize}
					{name}
					number={1}
					{avatar}
					{picture}
					frame={seatFrame(frame)}
					{flags}
					growIn={false}
				/>{/if}
		</div>
		{#if words?.tagline}<p class="tagline" data-testid="player-profile-tagline">
				{words.tagline}
			</p>{/if}
	</div>
	{#if links?.length}<ProfileLinks {links} />{/if}
	<dl class="rows">
		{#if token && character}
			<div class="row" data-testid="player-profile-token">
				<dt>{t('player.characterIcon')}</dt>
				<dd><CharacterPiece template="badge" characterId={token} {character} /></dd>
			</div>
		{/if}
		{#if words?.achievements}
			<div class="row" data-testid="player-profile-achievements">
				<dt>{t('achievements.title')}</dt>
				<dd class="medals">
					{#each words.achievements as shown, index (index)}
						{@const character = shown.character
							? setCharacters(shown.game).get(shown.character)
							: undefined}
						<span class="medal" title={shown.set}
							><AchievementMedallion {character} />{shown.name}</span
						>
					{/each}
				</dd>
			</div>
		{/if}
		{#each words?.details ?? [] as detail, index (index)}
			<div class="row" data-testid="player-profile-detail">
				<dt>{detail.label}</dt>
				<dd>{detail.text}</dd>
			</div>
		{/each}
	</dl>
</div>

<style>
	.card {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		padding-block: var(--space-4);
	}
	.disc {
		flex: none;
		padding: var(--space-3);
	}
	.tagline {
		min-width: 0;
		margin: 0;
		color: var(--on-surface-muted);
		font-style: italic;
		overflow-wrap: anywhere;
	}
	.medals {
		display: flex;
		flex-wrap: wrap;
		justify-content: end;
		gap: var(--space-2) var(--space-3);
		padding-block: var(--space-2);
	}
	.medal {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.rows {
		margin: 0;
	}
	/* Rows with dividers, as in Settings. */
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
		border-top: 1px solid var(--border);
	}
	dt {
		flex: none;
		max-width: 50%;
		color: var(--on-surface-muted);
	}
	dd {
		min-width: 0;
		margin: 0;
		text-align: end;
		overflow-wrap: anywhere;
	}
</style>
