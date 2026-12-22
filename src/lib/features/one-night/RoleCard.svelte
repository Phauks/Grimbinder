<script lang="ts">
	import type { CheeseRole } from '#lib/core/one-night/cheese-thief.ts';
	import type { OneNightRole } from '#lib/core/one-night/one-night.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { roleCharacter, type OneNightTitle } from './roles.ts';

	/** A player's card on their turn: a line above it, then the role on its token with its ability. */
	interface Props {
		game: OneNightTitle;
		role: OneNightRole | CheeseRole;
		lead: string;
	}

	let { game, role, lead }: Props = $props();
</script>

<div class="role" data-testid="role-card" data-role={role}>
	<p class="lead">{lead}</p>
	<CharacterPiece template="row" character={roleCharacter(game, role)} />
</div>

<style>
	.role {
		display: grid;
		gap: var(--space-1);
	}
</style>
