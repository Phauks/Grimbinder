<script lang="ts">
	import { AI_PARTS, type AiPart, type AiUse } from '#lib/core/workshop/workshop-ai.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * Whether AI was used to make an item, and what it made (Trevor, 2026-12-22, mockups-14 A).
	 * The parts are always there, off until AI helped create it is chosen, so nothing moves.
	 */
	interface Props {
		/** Undefined until something is chosen. */
		use: AiUse | undefined;
		made: AiPart[];
		disabled?: boolean;
		/** What the Helper made of it, which stays said. */
		byHelper?: readonly AiPart[];
		/** What the line under it says of that. */
		helperLine?: string;
	}
	let {
		use = $bindable(),
		made = $bindable(),
		disabled = false,
		byHelper = [],
		helperLine
	}: Props = $props();

	const toggle = (part: AiPart) =>
		(made = made.includes(part) ? made.filter((other) => other !== part) : [...made, part]);
</script>

<div class="field">
	<div class="two">
		<Select
			label={t('workshop.ai')}
			value={use}
			placeholder={t('workshop.ai.choose')}
			options={(['none', 'app', 'used'] as const).map((value) => ({
				value,
				label: t(`workshop.ai.${value}`),
				disabled: byHelper.length > 0 && value !== 'used'
			}))}
			{disabled}
			onChange={(value) => (use = value)}
		/>
		<fieldset>
			<legend>{t('workshop.ai.made')}</legend>
			<div class="chips">
				{#each AI_PARTS as part (part)}
					<Chip
						pressed={use === 'used' && made.includes(part)}
						disabled={disabled || use !== 'used' || byHelper.includes(part)}
						onclick={() => toggle(part)}>{t(`workshop.ai.${part}`)}</Chip
					>
				{/each}
			</div>
		</fieldset>
	</div>
	<p>
		{disabled ? t('workshop.ai.byAdmin') : (helperLine ?? t('workshop.ai.note'))}
	</p>
</div>

<style>
	.field {
		display: grid;
		gap: var(--space-2);
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(var(--u) * 14), 1fr));
		gap: var(--space-3);
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--space-2);
		color: var(--on-surface-muted);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: var(--text-sm);
	}
</style>
