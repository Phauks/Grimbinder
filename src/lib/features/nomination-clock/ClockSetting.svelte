<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import { keepSearchKind } from '#lib/features/workshop/search-kind.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import { nominationClocks } from './nomination-clocks.svelte.ts';

	/**
	 * The clock a vote on a nomination shows (Trevor, 2026-12-22): the app's own or one from the
	 * Library, on this board and on every phone and table display in its room. The last row opens
	 * Search at the Workshop's clocks.
	 */
	$effect(() => {
		void nominationClocks.load();
	});
	const BUILT_IN = 'built-in';
	const options = $derived([
		{ value: BUILT_IN, label: t('nomination-clock.builtIn') },
		...nominationClocks.list.map((clock) => ({ value: `clock:${clock.id}`, label: clock.name }))
	]);
	// One deleted elsewhere: shown as the app's own, as the board draws it.
	const value = $derived(nominationClocks.active ? `clock:${boardLooks.current.clock}` : BUILT_IN);
</script>

<SettingSelect
	label={t('nomination-clock.setting')}
	{value}
	{options}
	defaultValue={BUILT_IN}
	onChange={(choice) =>
		boardLooks.update({ clock: choice === BUILT_IN ? '' : choice.slice('clock:'.length) })}
	action={{
		value: 'find',
		label: t('nomination-clock.find'),
		run: () => {
			keepSearchKind('nomination-clock');
			void goto(resolve('/scripts'));
		}
	}}
/>
