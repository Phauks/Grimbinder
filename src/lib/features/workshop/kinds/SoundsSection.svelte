<script lang="ts">
	import { slotOf } from '#lib/core/sound/pack-edit.ts';
	import { slotName } from '#lib/features/sound/sound-names.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { KindSectionProps } from './kind-view.ts';
	import type { SoundView } from './sound-view.svelte.ts';

	/** A sound pack's recordings on its page, each to play here, with what it plays for and its length. */
	let { view }: KindSectionProps = $props();
	const sv = $derived(view as SoundView);
	const sounds = $derived(sv.sounds);
</script>

<PageSection title={t('workshop.sounds')} count={sounds?.sounds.length ?? 0}>
	{#if !sounds}
		<NoneState />
	{:else}
		<ul class="rows" data-testid="sound-pack-sounds">
			{#each sounds.sounds as sound (sound.id)}
				<li class="row">
					<IconButton
						icon={sv.player.hearing === sound.id ? 'soundStop' : 'soundPlay'}
						label={t(sv.player.hearing === sound.id ? 'workshop.stopSound' : 'workshop.playSound', {
							name: sound.name
						})}
						onclick={() => sv.player.hear(sound)}
					/>
					<span class="what">
						<span class="name">{sound.name}</span>
						<span class="muted"
							>{[slotName(slotOf(sound)), sv.player.length([sound]) ?? '']
								.filter(Boolean)
								.join(' · ')}</span
						>
						<span class="muted"
							>{[sound.licence ?? '', sound.credit ?? ''].filter(Boolean).join(' · ')}</span
						>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</PageSection>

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
