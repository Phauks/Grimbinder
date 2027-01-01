<script lang="ts">
	import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ChoiceIcon from './ChoiceIcon.svelte';
	import { pickName } from './outcome-text.ts';

	/**
	 * What a player chose, on a round token: its picture or its number. Face down until everyone
	 * has chosen, ticked once they have.
	 */
	interface Props {
		rule: SecretChoiceRule;
		pick?: string;
		ready?: boolean;
		won?: boolean;
		lost?: boolean;
		/** The picture alone, with no token under it: in what to choose from. */
		plain?: boolean;
	}

	let { rule, pick, ready = false, won = false, lost = false, plain = false }: Props = $props();

	const icon = $derived(rule.options?.find((o) => o.id === pick)?.icon);
</script>

<span class="face" class:won class:lost class:plain class:down={pick === undefined}
	>{#if pick === undefined}<Icon name={ready ? 'check' : 'timer'} />{:else if icon}<ChoiceIcon
			{icon}
			alt={plain ? '' : pickName(rule, pick)}
		/>{:else}<b>{pick}</b>{/if}</span
>

<style>
	.face {
		--s: var(--pick-size, 6.5rem);
		--choice-icon: calc(var(--s) * 0.6);
		display: grid;
		flex: none;
		place-items: center;
		box-sizing: border-box;
		width: var(--s);
		height: var(--s);
		border: calc(var(--s) * 0.035) solid var(--token-rim);
		border-radius: 50%;
		background: var(--token-face);
		box-shadow: var(--shadow);
		color: var(--on-token);
	}
	b {
		font-family: var(--font-heading);
		font-size: calc(var(--s) * 0.5);
		line-height: 1;
	}
	.won {
		border-color: var(--accent);
		box-shadow:
			0 0 0 calc(var(--s) * 0.04) var(--accent),
			0 0 calc(var(--s) * 0.1) calc(var(--s) * 0.04) var(--accent);
	}
	.lost {
		filter: brightness(0.72) saturate(0.7);
	}
	.down {
		border: 2px dashed var(--border); /* px-ok: hairline */
		background: var(--surface);
		box-shadow: none;
		color: var(--on-surface-muted);
		font-size: calc(var(--s) * 0.38);
	}
	.plain {
		border: 0;
		background: none;
		box-shadow: none;
		color: inherit;
		--choice-icon: var(--s);
	}
</style>
