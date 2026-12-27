<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { VoteTally } from './vote-tally.ts';

	/**
	 * The words beside a vote's clock: how many votes are needed, or beat who is on the block, and
	 * how many players are alive. With enough votes its hand becomes a tick, in the same space.
	 */
	interface Props {
		tally: VoteTally;
		/** Who is on the block, when these votes would beat them. */
		beats?: PlayerName;
		enough: boolean;
	}

	let { tally, beats, enough }: Props = $props();
	const { needed, alive, total } = $derived(tally);
	/** The words round the player's name. */
	const words = $derived(
		beats === undefined || needed === undefined
			? undefined
			: t('nomination-vote.toBeat', { needed, name: '\n' }).split('\n')
	);
</script>

<span class="sign" data-testid="vote-sign">
	{#if needed !== undefined}<b
			><Icon name={enough ? 'check' : 'vote'} weight="bold" />{#if words && beats}<span
					>{words[0]}<PlayerBadge name={beats} />{words[1]}</span
				>{:else}{t('nomination-vote.needed', { needed })}{/if}</b
		>{/if}
	<span class="alive">{t('nomination-vote.alive', { alive, total })}</span>
</span>

<style>
	.sign {
		display: flex;
		align-items: center;
		gap: 0.7em;
		white-space: nowrap;
	}
	b {
		display: flex;
		align-items: center;
		gap: 0.3em;
		--icon-size: 1em;
	}
	b + .alive {
		padding-inline-start: 0.7em;
		border-inline-start: calc(0.06 * var(--u)) solid var(--sign-line, var(--row-line));
	}
</style>
