<script lang="ts">
	import {
		matchingPreset,
		paramPreset,
		type ParamSet,
		type Params
	} from '#lib/core/backgrounds/params.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import ParamRows from './ParamRows.svelte';

	/**
	 * A background's own settings, its preset and each setting: in the Customise dialog and on a
	 * background's Workshop page (Trevor, 2026-12-18: "if a background is customizable, then we
	 * should profer those controls in the store as well").
	 */
	interface Props {
		background: ParamSet;
		params: Params;
		onChange: (params: Params) => void;
	}
	let { background, params, onChange }: Props = $props();

	/** The preset the settings match, or '' once a setting is someone's own. */
	const preset = $derived(matchingPreset(background, params) ?? '');
</script>

<div data-testid="background-customise">
	<SettingSelect
		label="Preset"
		value={preset}
		options={[
			...Object.keys(background.presets).map((name) => ({ value: name, label: name })),
			...(preset ? [] : [{ value: '', label: 'Your own' }])
		]}
		onChange={(name) => {
			if (name) onChange(paramPreset(background, name));
		}}
	/>
	<ParamRows params={background.params} values={params} {onChange} />
</div>
