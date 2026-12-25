<script lang="ts">
	import {
		formatParam,
		paramOff,
		type BackgroundParam,
		type ParamValue,
		type Params
	} from '#lib/core/backgrounds/params.ts';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';

	/** A row for each setting of a background's scene (BackgroundParams) or layer (LayerSettings). */
	interface Props {
		params: readonly BackgroundParam[];
		values: Params;
		onChange: (values: Params) => void;
	}
	let { params, values, onChange }: Props = $props();
	const set = (id: string, value: ParamValue) => onChange({ ...values, [id]: value });
</script>

{#each params as param (param.id)}
	{@const value = values[param.id]}
	{@const off = paramOff(param, values)}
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

<style>
	.param.off {
		opacity: 0.4;
	}
</style>
