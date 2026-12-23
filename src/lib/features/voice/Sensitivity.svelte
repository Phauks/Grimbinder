<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import type { MicCheck } from './mic-check.svelte.ts';

	/**
	 * Microphone sensitivity on the microphone's level (Trevor's pick, 2026-12-23: "1: thin bars"):
	 * the bars light up as the person speaks, green once they are loud enough to be sent, and the
	 * marker sets how loud that is, or Automatic does. Push to talk sends whatever it hears while
	 * held, so there is nothing to set then.
	 */
	interface Props {
		check: MicCheck;
		onCheck: () => void;
		/** Set differently: the voice being sent takes it on. */
		onChange: () => void;
	}
	let { check, onCheck, onChange }: Props = $props();

	const BARS = Array.from({ length: 44 }, (_, i) => (i + 0.5) / 44);
	const set = $derived(callSettings.current.sensitivity);
	const push = $derived(callSettings.current.talk === 'push');
	const edge = $derived(push ? 0 : set.auto ? check.edge : set.level);

	function change(patch: Partial<typeof set>): void {
		callSettings.update({ sensitivity: { ...set, ...patch } });
		check.keep();
		onChange();
	}
</script>

<div class="sensitivity" data-testid="sensitivity">
	<div class="head">
		<span id="sensitivity-title">{t('voice.sensitivity.title')}</span>
		<Toggle
			label={t('voice.sensitivity.auto')}
			checked={set.auto}
			disabled={push}
			onChange={(auto) => change({ auto })}
		/>
	</div>
	<div class="row">
		<div class="slider" style:--edge={edge}>
			<div
				class="bars"
				role="meter"
				aria-label={t('voice.health.level')}
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={Math.round(check.level * 100)}
				data-testid="call-level"
				data-checking={check.checking}
				data-sent={check.sent}
			>
				{#each BARS as at (at)}<i
						class:loud={at > edge}
						class:lit={check.checking && at < check.level}
					></i>{/each}
			</div>
			<input
				type="range"
				min="0"
				max="1"
				step="0.01"
				value={edge}
				disabled={push || set.auto}
				aria-labelledby="sensitivity-title"
				aria-valuetext={edge ? `${Math.round(edge * 100)}%` : t('voice.sensitivity.all')}
				oninput={(event) => change({ level: Number(event.currentTarget.value) })}
			/>
			<span class="marker"></span>
		</div>
		<IconButton
			outlined
			icon="soundResume"
			label={t('voice.health.check')}
			disabled={check.checking}
			data-testid="call-check"
			onclick={onCheck}
		/>
	</div>
</div>

<style>
	.sensitivity {
		display: grid;
		gap: var(--space-1);
	}
	.head,
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.head {
		justify-content: space-between;
	}
	#sensitivity-title {
		color: var(--on-surface-muted);
	}
	.slider {
		--marker: calc(0.375 * var(--u));
		position: relative;
		flex: 1;
		min-inline-size: 0;
		block-size: var(--tap-target);
		border-radius: var(--radius-sm);
	}
	.slider:has(input:focus-visible) {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	.bars {
		position: absolute;
		inset: 25% 0;
		display: flex;
		justify-content: space-between;
	}
	i {
		inline-size: calc(0.1875 * var(--u));
		border-radius: var(--radius-full);
		background: var(--level-bar);
	}
	.loud {
		background: var(--level-bar-loud);
	}
	.lit {
		background: var(--level-bar-lit);
	}
	[data-sent='true'] .lit {
		background: var(--call-speaking);
	}
	/* Drawn by .marker; its thumb is as wide, so a drag starts and ends where the marker is. */
	input {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		margin: 0;
		appearance: none;
		opacity: 0;
		cursor: pointer;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		inline-size: var(--marker);
		block-size: var(--tap-target);
	}
	input::-moz-range-thumb {
		inline-size: var(--marker);
		block-size: var(--tap-target);
		border: 0;
	}
	input:disabled {
		cursor: default;
	}
	.marker {
		position: absolute;
		inset-block: 8%;
		inset-inline-start: calc(var(--edge) * (100% - var(--marker)));
		inline-size: var(--marker);
		border-radius: var(--radius-full);
		background: var(--accent);
		box-shadow: 0 0 0 calc(0.1875 * var(--u)) var(--dialog-background);
		pointer-events: none;
	}
	input:disabled + .marker {
		background: var(--level-bar-lit);
	}
</style>
