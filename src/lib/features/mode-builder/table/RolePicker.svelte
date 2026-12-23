<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import type { TeamsAndRoles } from './table-fields.ts';

	/** The roles a player can have in the test of a game the app runs, with how many the test has. */
	interface Props {
		game: TeamsAndRoles;
		/** The role of the player being changed. */
		selected?: string;
		countOf: (role: string) => number;
		disabled?: boolean;
		onPick: (role: string) => void;
	}
	let { game, selected, countOf, disabled = false, onPick }: Props = $props();
</script>

<div class="roles" role="group" aria-label={t('table-designer.roles')} data-testid="test-roles">
	{#each game.types as role (role.id)}
		<Button
			variant="field"
			aria-pressed={selected === role.id}
			{disabled}
			onclick={() => onPick(role.id)}
		>
			<span class="role">
				<span>{role.one || role.id}</span>
				<CountBadge count={countOf(role.id)} times />
			</span>
		</Button>
	{/each}
</div>

<style>
	.roles {
		display: grid;
		gap: var(--space-2);
	}
	.role {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		width: 100%;
	}
</style>
