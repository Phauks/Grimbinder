<script lang="ts">
	import { slotOf } from '#lib/core/sound/pack-edit.ts';
	import type { PackSound } from '#lib/core/sound/sound-pack.ts';
	import CreditNames from '#lib/features/credits/CreditNames.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { PackPlayer } from './pack-player.svelte.ts';
	import { slotName } from './sound-names.svelte.ts';

	/**
	 * A sound pack's recordings, each to play here, with what it plays for and its length: on its
	 * Workshop page and in the Library's pane.
	 */
	interface Props {
		sounds: readonly PackSound[];
		player: PackPlayer;
	}

	let { sounds, player }: Props = $props();
</script>

<ul class="rows" data-testid="sound-pack-sounds">
	{#each sounds as sound (sound.id)}
		<li class="row">
			<IconButton
				icon={player.hearing === sound.id ? 'soundStop' : 'soundPlay'}
				label={t(player.hearing === sound.id ? 'workshop.stopSound' : 'workshop.playSound', {
					name: sound.name
				})}
				onclick={() => player.hear(sound)}
			/>
			<span class="what">
				<span class="name">{sound.name}</span>
				<span class="muted"
					>{[slotName(slotOf(sound)), player.length([sound]) ?? '']
						.filter(Boolean)
						.join(' · ')}</span
				>
				<span class="muted">
					{#if sound.people?.length}
						{sound.licence ? `${sound.licence} · ` : ''}<CreditNames people={sound.people} />
					{:else}
						{[sound.licence ?? '', sound.credit ?? ''].filter(Boolean).join(' · ')}
					{/if}
				</span>
				{#if sound.tags}
					<!-- Seen before the pack is added, by whoever would rather not hear it. -->
					<span class="muted"
						>{sound.tags.map((tag) => t(`settings.soundTag.${tag}`)).join(' · ')}</span
					>
				{/if}
			</span>
		</li>
	{/each}
</ul>

<style>
	.rows {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
		display: grid;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
