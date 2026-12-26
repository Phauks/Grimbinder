<script lang="ts">
	import { isSettingName } from '#lib/core/backgrounds/shader-check.ts';
	import {
		MAX_SETTING_LABEL,
		readSetting,
		type ShaderSetting
	} from '#lib/core/backgrounds/shader-layer.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/**
	 * A setting whoever writes a shader gives it: a colour, a slider or a switch that people who
	 * can't write code can change, and its name in the code.
	 */
	interface Props {
		open?: boolean;
		/** The one being changed; without it, a new one. */
		setting?: ShaderSetting;
		/** The names the shader's other settings have. */
		taken: readonly string[];
		onSave: (setting: ShaderSetting) => void;
		onDelete: () => void;
	}
	let { open = $bindable(false), setting, taken, onSave, onDelete }: Props = $props();

	type Kind = ShaderSetting['type'];
	const KINDS: Kind[] = ['colour', 'range', 'toggle'];
	const UNITS = ['times', 'percent', 'count', 'degrees'] as const;

	let label = $state('');
	let typedId = $state<string>();
	let type = $state<Kind>('colour');
	let min = $state('0');
	let max = $state('1');
	let step = $state('0.01');
	let unit = $state<(typeof UNITS)[number]>('times');

	$effect.pre(() => {
		if (!open) return;
		label = setting?.label ?? '';
		typedId = setting?.id;
		type = setting?.type ?? 'colour';
		const slider = setting?.type === 'range' ? setting : undefined;
		min = String(slider?.min ?? 0);
		max = String(slider?.max ?? 1);
		step = String(slider?.step ?? 0.01);
		unit = UNITS.find((u) => u === slider?.unit) ?? 'times';
	});

	/** A name for the code made from the label: "Wave height" is waveHeight. */
	const fromLabel = $derived(
		label
			.normalize('NFD')
			.replace(/[^A-Za-z0-9 ]/g, '')
			.trim()
			.replace(/ +(\w)/g, (_, c: string) => c.toUpperCase())
			.replace(/^[A-Z]/, (c) => c.toLowerCase())
			.slice(0, 24)
	);
	const id = $derived(typedId ?? fromLabel);
	const made = $derived(
		readSetting({
			id,
			label,
			type,
			value: setting?.type === type ? setting.value : undefined,
			...(type === 'range' ? { min: Number(min), max: Number(max), step: Number(step), unit } : {})
		})
	);
	/** What to put right, in the one line kept for it. */
	const wrong = $derived.by(() => {
		if (!id) return '';
		if (!isSettingName(id)) return t('background-builder.settingNameWrong');
		if (taken.includes(id)) return t('background-builder.settingNameTaken', { name: id });
		return typeof made === 'string' ? t('background-builder.settingNumbersWrong') : '';
	});
	function save() {
		if (typeof made === 'string' || wrong) return;
		onSave(made);
		open = false;
	}
</script>

<Dialog
	bind:open
	title={t(setting ? 'background-builder.changeSetting' : 'background-builder.addSetting')}
>
	<div class="fields">
		<TextField
			label={t('background-builder.settingLabel')}
			maxlength={MAX_SETTING_LABEL}
			bind:value={label}
		/>
		<TextField
			label={t('background-builder.settingId')}
			maxlength={24}
			bind:value={() => id, (typed) => (typedId = typed)}
		/>
		<Select
			label={t('background-builder.settingKind')}
			value={type}
			options={KINDS.map((kind) => ({
				value: kind,
				label: t(`background-builder.settingKind.${kind}`)
			}))}
			onChange={(kind) => (type = kind as Kind)}
		/>
		<div class="numbers">
			<TextField
				label={t('background-builder.settingMin')}
				inputmode="decimal"
				disabled={type !== 'range'}
				bind:value={min}
			/>
			<TextField
				label={t('background-builder.settingMax')}
				inputmode="decimal"
				disabled={type !== 'range'}
				bind:value={max}
			/>
			<TextField
				label={t('background-builder.settingStep')}
				inputmode="decimal"
				disabled={type !== 'range'}
				bind:value={step}
			/>
		</div>
		<Select
			label={t('background-builder.settingUnit')}
			value={unit}
			disabled={type !== 'range'}
			options={UNITS.map((u) => ({ value: u, label: t(`background-builder.unit.${u}`) }))}
			onChange={(u) => (unit = u as typeof unit)}
		/>
		<p class="wrong" role="status">{wrong}</p>
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!id || wrong !== ''}>
			{#snippet start()}
				{#if setting}
					<DeleteButton
						label={t('background-builder.deleteSetting')}
						onclick={() => {
							onDelete();
							open = false;
						}}
					/>
				{/if}
			{/snippet}
		</ModalActions>
	{/snippet}
</Dialog>

<style>
	.fields {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.numbers {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.wrong {
		min-height: 1.4em;
		margin: 0;
		color: var(--accent);
	}
</style>
