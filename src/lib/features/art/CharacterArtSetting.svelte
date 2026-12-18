<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import AddArtPackDialog from './AddArtPackDialog.svelte';
	import { characterArt, type ArtChoice } from './art-packs.svelte.ts';

	/**
	 * Settings' Character art (Trevor, 2026-12-17): the app's own icons, an art pack added on
	 * this device, or the one the Storyteller's device offers the room this phone is in. The
	 * drop-down's last row adds a pack.
	 */
	let adding = $state(false);
	/** The drop-down's Add row: never a choice. */
	const ADD = 'add';

	$effect(() => {
		void characterArt.load();
	});

	const options = $derived.by(() => {
		const list: { value: string; label: string }[] = [
			{ value: 'none', label: t('art.appIcons') },
			...characterArt.packs.map((pack) => ({
				value: `pack:${pack.id}`,
				label: pack.name
			}))
		];
		const offered = characterArt.offered;
		if (offered || characterArt.choice === 'storyteller')
			list.push({
				value: 'storyteller',
				label: offered ? t('art.storyteller', { name: offered.name }) : t('art.storytellerGone')
			});
		return list;
	});
	// A pack deleted elsewhere: shown as the app's icons, as the board draws them.
	const value = $derived<string>(
		options.some((o) => o.value === characterArt.choice) ? characterArt.choice : 'none'
	);
</script>

<SettingSelect
	label={t('art.setting')}
	{value}
	{options}
	defaultValue="none"
	onChange={(choice) => characterArt.choose(choice as ArtChoice)}
	action={{ value: ADD, label: t('art.add'), run: () => (adding = true) }}
/>

<AddArtPackDialog bind:open={adding} />
