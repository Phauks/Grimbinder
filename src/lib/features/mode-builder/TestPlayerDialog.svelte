<script lang="ts">
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { typeOrder } from '#lib/core/data/ruleset/ports.ts';
	import {
		rawTests,
		withCharacter,
		withoutPlayer,
		withPlayer,
		withTest,
		type RawTest
	} from '#lib/core/item-tests/edit-tests.ts';
	import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
	import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { Designer } from './designer.svelte.ts';
	import { modeDraft } from './draft.svelte.ts';
	import RolePicker from './elections/RolePicker.svelte';
	import type { TestTable } from './test-table.ts';

	/**
	 * A test's players, by the character each has (M100): Add a player stays open so a whole
	 * table is a tap for each player, and a player already in the test opens here to change
	 * character or leave. One a step or check names can't leave until it no longer does.
	 */
	interface Props {
		open: boolean;
		designer: Designer;
		test: AnyItemTest;
		table: TestTable;
		/** The player's place in the test; none to add players. */
		at?: number;
	}

	let { open = $bindable(), designer, test, table, at }: Props = $props();

	const raw = $derived(rawTests(designer.testsJson)[designer.openAt] ?? {});
	const cast = $derived(test.cast ?? []);
	const player = $derived(at === undefined ? '' : SEAT_NAMES[at]);
	const fileWith = (next: RawTest | undefined) =>
		withTest(designer.testsJson, designer.openAt, next);
	const without = $derived(at === undefined ? undefined : withoutPlayer(raw, at, table.forms));
	const canLeave = $derived(without !== undefined && designer.testsRead(fileWith(without)));

	function pick(id: string) {
		if (at === undefined) {
			modeDraft.setTests(fileWith(withPlayer(raw, id, table.forms)));
			return;
		}
		modeDraft.setTests(fileWith(withCharacter(raw, at, id, table.forms)));
		open = false;
	}

	function leave() {
		modeDraft.setTests(fileWith(without));
		open = false;
	}

	const inTest = (id: string) => cast.filter((c) => c === id).length;
	const full = $derived(at === undefined && cast.length >= SEAT_NAMES.length);
</script>

<Dialog
	bind:open
	title={at === undefined ? t('modes.tests.addPlayer') : player}
	size={table.election ? undefined : 'full'}
	headActions={at === undefined ? undefined : remove}
>
	{#if table.election}
		<RolePicker
			game={table.election}
			selected={at === undefined ? undefined : cast[at]}
			countOf={inTest}
			disabled={full}
			onPick={pick}
		/>
	{:else}
		<CharacterPicker
			characters={table.choices}
			types={typeOrder(table.ruleset)}
			selected={at === undefined ? [] : [cast[at] as CharacterId]}
			marker={(c) => (inTest(c.id) ? t('modes.tests.inTest', { count: inTest(c.id) }) : undefined)}
			disabledReason={() => (full ? t('modes.tests.full') : undefined)}
			onSelect={pick}
		/>
	{/if}
</Dialog>

{#snippet remove()}
	<DeleteButton
		label={t(canLeave ? 'modes.tests.removePlayer' : 'modes.tests.playerNamed', { player })}
		disabled={!canLeave}
		onclick={leave}
	/>
{/snippet}
