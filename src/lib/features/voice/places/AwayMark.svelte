<script lang="ts">
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * On the seat of someone talking somewhere else, where the table may see it: the place they
	 * went to, or who they talk privately with (TalkMark).
	 */
	interface Props {
		icon: IconSlot;
		text: string;
		testid: string;
	}
	let { icon, text, testid }: Props = $props();
</script>

<span class="mark" data-testid={testid}><Icon name={icon} /><span class="text">{text}</span></span>

<style>
	.mark {
		position: absolute;
		z-index: var(--z-above);
		inset-block-start: -8%;
		inset-inline-start: 50%;
		translate: -50% 0;
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		max-inline-size: calc(8 * var(--u));
		padding: 0.15em 0.55em;
		border-radius: var(--radius-full);
		background: var(--heading);
		color: var(--surface);
		font-size: 0.8rem;
		font-weight: 700;
		line-height: calc(1.3 * var(--line-spacing));
		white-space: nowrap;
		box-shadow: var(--shadow);
		pointer-events: none;
	}
	.text {
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
