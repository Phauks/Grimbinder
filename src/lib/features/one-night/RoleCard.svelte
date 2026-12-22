<script lang="ts">
	import type { CheeseRole } from '#lib/core/one-night/cheese-thief.ts';
	import type { OneNightRole } from '#lib/core/one-night/one-night.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { roleCharacter, type OneNightTitle } from './roles.ts';

	/** A player's card on their turn: the role on its token with its ability. */
	interface Props {
		game: OneNightTitle;
		role: OneNightRole | CheeseRole;
	}

	let { game, role }: Props = $props();
</script>

<div data-testid="role-card" data-role={role}>
	<CharacterPiece template="row" character={roleCharacter(game, role)} />
</div>
