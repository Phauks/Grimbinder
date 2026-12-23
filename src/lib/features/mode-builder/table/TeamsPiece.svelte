<script lang="ts">
	import { newId } from '#lib/core/modes/table-edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Designer } from '../designer.svelte.ts';
	import EntryList from './EntryList.svelte';

	/** The teams of a game the app runs: each one's name and colour, and a new one by name. */
	type Team = { readonly id: string; readonly name: string };
	interface Props {
		designer: Designer;
		teams: readonly Team[];
		/** Whether something in the game is still on the team, so it can't go. */
		used: (id: string) => boolean;
		onChange: (change: <T extends Team>(teams: readonly T[]) => (T | Team)[]) => void;
	}
	let { designer, teams, used, onChange }: Props = $props();
</script>

<EntryList
	{designer}
	path="game.alignments"
	entries={teams.map(({ id, name }) => ({ id, label: name || id, locked: used(id) }))}
	fields={['name', 'colour']}
	onRemove={(id) => onChange((all) => all.filter((team) => team.id !== id))}
	add={{
		label: t('table-designer.newTeam'),
		run: (name) => onChange((all) => [...all, { id: newId(name, all), name }])
	}}
/>
