<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * The Storyteller's "Out of the call" list (Trevor, 2026-12-17: moderation mockups OK'd):
	 * everyone taken out, each with Let back in. They hear, see and say nothing in the call or
	 * its chat until then. The caller gives the list its heading.
	 */
	interface Props {
		call: VoiceCall;
		nameOf: (member: string) => string;
	}
	let { call, nameOf }: Props = $props();
	const out = $derived(call.moderation.all?.removed ?? []);
</script>

<ul class="out" data-testid="call-out-list">
	{#each out as member (member)}
		<li data-member={member}>
			<PlayerBadge name={nameOf(member) as PlayerName} />
			<Button
				aria-label={t('voice.moderation.letBackNamed', { name: nameOf(member) })}
				onclick={() => call.moderate(member, 'remove', false)}
				>{t('voice.moderation.letBack')}</Button
			>
		</li>
	{:else}
		<NoneState as="li" icon="callRemove" text={t('none.players')} />
	{/each}
</ul>

<style>
	.out {
		display: grid;
		gap: var(--space-1);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-width: 0;
	}
</style>
