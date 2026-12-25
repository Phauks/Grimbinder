<script lang="ts">
	import {
		formatParam,
		matchingPreset,
		paramOff,
		paramPreset,
		type ParamSet,
		type ParamValue,
		type Params
	} from '#lib/core/backgrounds/params.ts';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';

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
	const set = (id: string, value: ParamValue) => onChange({ ...params, [id]: value });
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
	{#each background.params as param (param.id)}
		{@const value = params[param.id]}
		{@const off = paramOff(param, params)}
		{#if param.type === 'colour'}
			<!-- A colour picker has no disabled state of its own: held in place, faded. -->
			<div class="param" class:off inert={off}>
				<SettingColor
					label={param.label}
					value={String(value)}
					custom={value !== param.value}
					onChange={(v) => set(param.id, v)}
					onReset={() => set(param.id, param.value)}
				/>
			</div>
		{:else if param.type === 'range'}
			<SettingSlider
				label={param.label}
				value={Number(value)}
				min={param.min}
				max={param.max}
				step={param.step}
				defaultValue={param.value}
				format={(v) => formatParam(param, v)}
				disabled={off}
				onChange={(v) => set(param.id, v)}
			/>
		{:else if param.type === 'choice'}
			<SettingSelect
				label={param.label}
				value={String(value)}
				options={Object.entries(param.options).map(([id, label]) => ({ value: id, label }))}
				disabled={off}
				onChange={(v) => set(param.id, v)}
			/>
		{:else}
			<SettingToggle
				label={param.label}
				checked={value === true}
				disabled={off}
				onChange={(v) => set(param.id, v)}
			/>
		{/if}
	{/each}
</div>

<style>
	.param.off {
		opacity: 0.4;
	}
</style>
