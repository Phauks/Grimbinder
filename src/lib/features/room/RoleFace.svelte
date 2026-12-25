<script lang="ts">
	import {
		alignmentLabel,
		startsOn,
		gameTeamTone
	} from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import { roleKey, type SeatRole } from '#lib/core/sync/seat-roles.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { iconUrl } from '#lib/features/characters/icon-url.ts';
	import FairPlayNotice from '#lib/features/show/FairPlayNotice.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import { noLongPress } from '#lib/ui/no-long-press.ts';

	/**
	 * One player's character, held to see (Trevor, 2026-10-26: "It becomes a hold to see"), with
	 * its name, ability and alignment: in a dialog (RoleCard) and in the middle of the player's own
	 * board (CharacterCard).
	 */
	interface Props {
		role?: SeatRole;
		character?: Character;
		/** The first hold of a role, to tell the Storyteller. */
		onSeen?: () => void;
		/** On the board: the fair-play line is short, its words a tap away. */
		small?: boolean;
	}

	let { role, character, onSeen, small = false }: Props = $props();

	/** Only an alignment: "You are Evil" (a Traveller with no character to draw). */
	const alignmentOnly = $derived(!!role && !role.characterId);
	const alignment = $derived(role?.alignment ?? (character ? startsOn(character) : undefined));

	let held = $state(false);
	let told = '';
	function onhold(on: boolean) {
		const key = role && roleKey(role);
		if (!on || !key || told === key) return;
		told = key;
		onSeen?.();
	}
</script>

<div class="role" class:small data-testid="role-card" {@attach noLongPress}>
	<HoldToSee
		label={t('setup.reveal.hold')}
		tapLabel={t('setup.reveal.tap')}
		testid="role-hold"
		bind:held
		preload={[character && iconUrl(character)]}
		{onhold}
	>
		{#if character}
			<CharacterToken {character} size={small ? 144 : 160} />
		{:else}
			<span class="alignment-face" data-alignment={gameTeamTone(alignment) ?? alignment}
				>{t('room.role.team', { team: alignmentLabel(alignment ?? 'good') })}</span
			>
		{/if}
	</HoldToSee>
	<!-- The name, ability and alignment are laid out while hidden, so seeing them moves
	     nothing (Trevor, 2026-10-28: "there is reflow when revealing character"). -->
	<p class="name" class:secret={!held} aria-hidden={!held} data-testid="role-name">
		{#if character}<CharacterPiece
				template="badge"
				characterId={character.id}
				{character}
				{alignment}
				interactive={false}
			/>{/if}
	</p>
	<p class="ability" class:secret={!held} aria-hidden={!held} data-testid="role-ability">
		{character?.ability ?? ''}
	</p>
	<!-- An alignment the player is told (a Traveller's, or one the Storyteller chose). -->
	<p class="told" class:secret={!held} aria-hidden={!held} data-testid="role-alignment">
		{role?.alignment && !alignmentOnly
			? t('room.role.team', { team: alignmentLabel(role.alignment) })
			: ''}
	</p>
	<!-- Before and while the character shows (Trevor, 2026-10-27). -->
	<FairPlayNotice kind="secret" short={small} />
</div>

<style>
	.secret {
		visibility: hidden;
	}
	.role {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		text-align: center;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
	}
	.alignment-face {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		width: calc(10 * var(--u));
		height: calc(10 * var(--u));
		padding: var(--space-3);
		border-radius: 50%;
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
		font-family: var(--font-heading);
		font-size: 1.3rem;
	}
	.alignment-face[data-alignment='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
	.alignment-face[data-alignment^='team-'] {
		background: var(--team);
		forced-color-adjust: none;
		color: var(--on-team);
	}
	.name {
		display: grid;
		place-items: center;
		min-height: var(--tap-target);
		margin: 0;
		font-size: 1.3rem;
	}
	.told {
		min-height: 1.4em;
		margin: 0;
		font-weight: 600;
	}
	.ability {
		min-height: 2.6em;
		max-width: 28rem;
		margin: 0;
		font-family: var(--font-ability);
	}
	/* On the board the card is narrow, and on a phone shorter too. */
	.small {
		gap: var(--space-1);
	}
	.small .name {
		min-height: 0;
		font-size: 1.1rem;
	}
	.small .ability {
		font-size: 0.95rem;
	}
	.small .told:empty {
		display: none;
	}
	@media (max-width: 40rem) {
		.small .ability {
			font-size: 0.85rem;
			line-height: calc(1.3 * var(--line-spacing));
		}
		/* One line in the narrow card. */
		.small :global([data-testid='fair-play']) {
			font-size: 0.7rem;
			white-space: nowrap;
		}
	}
</style>
