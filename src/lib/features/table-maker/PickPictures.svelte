<script lang="ts">
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/** A button that picks pictures from the device; off while the last ones are being read. */
	interface Props {
		label: string;
		onPick: (files: File[]) => Promise<void>;
		multiple?: boolean;
		icon?: IconSlot;
		disabled?: boolean;
		testid: string;
	}
	let {
		label,
		onPick,
		multiple = false,
		icon = 'uploadFile',
		disabled = false,
		testid
	}: Props = $props();

	let input = $state<HTMLInputElement>();
	let reading = $state(false);

	async function picked() {
		const files = [...(input?.files ?? [])];
		// Picking the same one again is a change too.
		if (input) input.value = '';
		if (!files.length) return;
		reading = true;
		await onPick(files).finally(() => (reading = false));
	}
</script>

<Button {icon} disabled={disabled || reading} onclick={() => input?.click()}>{label}</Button>
<input
	bind:this={input}
	type="file"
	accept="image/*"
	{multiple}
	hidden
	onchange={() => void picked()}
	data-testid={testid}
/>
