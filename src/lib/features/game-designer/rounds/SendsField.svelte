<script lang="ts">
	import type { TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';

	/** The cards each player passes at once: how many to the left, the right and across. */
	type Sends = TrickParts['pass'][number];
	interface Props {
		sends: Sends;
		onChange: (sends: Sends) => void;
		testid: string;
	}
	let { sends, onChange, testid }: Props = $props();

	const TO = ['left', 'right', 'across'] as const;
	const MOST = 10;
	const sent = (to: (typeof TO)[number]) =>
		sends.reduce((sum, send) => sum + (send.to === to ? send.count : 0), 0);
	const set = (to: (typeof TO)[number], count: number) =>
		onChange(
			TO.map((side) => ({ count: side === to ? count : sent(side), to: side })).filter(
				(send) => send.count
			)
		);
</script>

<div class="sends">
	{#each TO as to (to)}
		<NumberSelect
			label={t(`trick-designer.to.${to}`)}
			max={MOST}
			value={sent(to)}
			onchange={(count) => set(to, count)}
			testid="{testid}-{to}"
		/>
	{/each}
</div>

<style>
	.sends {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
