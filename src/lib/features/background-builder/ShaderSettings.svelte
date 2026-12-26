<script lang="ts">
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import {
		MAX_SHADER_SETTINGS,
		type ShaderSetting,
		type ShaderSource
	} from '#lib/core/backgrounds/shader-layer.ts';
	import ParamRows from '#lib/features/board/ParamRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import type { LayerList } from './layer-list.svelte.ts';
	import ShaderCode from './ShaderCode.svelte';
	import ShaderSettingDialog from './ShaderSettingDialog.svelte';

	/** A shader layer on the builder: its code, and the settings its author gives other people. */
	interface Props {
		list: LayerList;
		layer: Layer;
		shader: ShaderSource;
	}
	let { list, layer, shader }: Props = $props();
	let tab = $state<'code' | 'settings'>('code');
	let open = $state(false);
	let changing = $state.raw<ShaderSetting>();

	function edit(setting?: ShaderSetting) {
		changing = setting;
		open = true;
	}
	function put(setting: ShaderSetting | undefined) {
		const at = changing ? shader.settings.findIndex(({ id }) => id === changing?.id) : -1;
		const settings =
			at < 0
				? [...shader.settings, ...(setting ? [setting] : [])]
				: shader.settings.toSpliced(at, 1, ...(setting ? [setting] : []));
		const params = Object.fromEntries(
			settings.map(({ id, value }) => [
				id,
				id === setting?.id ? value : (layer.params[id] ?? value)
			])
		);
		list.change({ shader: { ...shader, settings }, params });
	}
</script>

<Tabs
	label={t('background-builder.shaderTabs')}
	bind:value={tab}
	tabs={[
		{ value: 'code', label: t('background-builder.code') },
		{ value: 'settings', label: t('background-builder.settings') }
	]}
>
	{#snippet panel(shown)}
		{#if shown === 'code'}
			<ShaderCode
				{shader}
				problem={list.shaderProblem}
				onChange={(code) => list.change({ shader: { ...shader, code } })}
			/>
		{:else}
			<ParamRows
				params={shader.settings}
				values={layer.params}
				onChange={(params) => list.change({ params })}
			/>
			<div class="own">
				<Button
					variant="quiet"
					icon="add"
					disabled={shader.settings.length >= MAX_SHADER_SETTINGS}
					onclick={() => edit()}>{t('background-builder.addSetting')}</Button
				>
				<Menu
					label={t('background-builder.changeSetting')}
					icon="edit"
					items={shader.settings.map((setting) => ({
						value: setting.id,
						label: setting.label,
						onSelect: () => edit(setting)
					}))}
				/>
			</div>
		{/if}
	{/snippet}
</Tabs>

<ShaderSettingDialog
	bind:open
	setting={changing}
	taken={shader.settings.flatMap(({ id }) => (id === changing?.id ? [] : [id]))}
	onSave={put}
	onDelete={() => put(undefined)}
/>

<style>
	.own {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-top: var(--space-3);
	}
</style>
