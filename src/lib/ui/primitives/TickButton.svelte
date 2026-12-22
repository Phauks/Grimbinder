<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * A checklist row's tick: an empty circle, filled with a check once done. Said as a checkbox,
	 * so it is named for what it ticks, never for the state.
	 */
	interface Props {
		label: string;
		checked: boolean;
		disabled?: boolean;
		onChange: (checked: boolean) => void;
	}

	let { label, checked, disabled = false, onChange }: Props = $props();
</script>

<button
	type="button"
	role="checkbox"
	aria-checked={checked}
	aria-label={label}
	{disabled}
	onclick={() => onChange(!checked)}
	><span class="circle"
		>{#if checked}<Icon name="check" />{/if}</span
	></button
>

<style>
	button {
		flex: none;
		display: grid;
		place-items: center;
		inline-size: var(--tap-target);
		block-size: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface);
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.circle {
		display: grid;
		place-items: center;
		inline-size: 1.5rem;
		block-size: 1.5rem;
		box-sizing: border-box;
		border: 0.125rem solid var(--on-surface-muted);
		border-radius: 50%;
		--icon-size: 1rem;
	}
	button[aria-checked='true'] .circle {
		border-color: var(--heading);
		background: var(--heading);
		color: var(--surface);
	}
</style>
