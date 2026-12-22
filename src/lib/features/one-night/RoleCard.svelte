<script lang="ts">
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { roleCharacter } from './roles.ts';

	/** A player's card on their turn: the role on its token with its ability. */
	interface Props {
		rules: NightRules;
		role: string;
	}

	let { rules, role }: Props = $props();
</script>

<div data-testid="role-card" data-role={role}>
	<CharacterPiece template="row" character={roleCharacter(rules, role)} />
</div>
