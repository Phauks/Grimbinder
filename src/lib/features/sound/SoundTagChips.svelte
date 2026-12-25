<script lang="ts">
	import { SOUND_TAGS, type SoundTag } from '#lib/core/sound/sound-tags.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';

	/** Every sound tag as an on or off chip: what a recording holds, or what a device skips. */
	interface Props {
		chosen: readonly SoundTag[];
		/** Names the group, such as the recording the tags are for. */
		label: string;
		onChange: (chosen: SoundTag[]) => void;
	}
	let { chosen, label, onChange }: Props = $props();

	const toggle = (tag: SoundTag) =>
		onChange(SOUND_TAGS.filter((each) => (each === tag) !== chosen.includes(each)));
</script>

<div class="chips" role="group" aria-label={label}>
	{#each SOUND_TAGS as tag (tag)}
		<Chip pressed={chosen.includes(tag)} onclick={() => toggle(tag)}>
			{t(`settings.soundTag.${tag}`)}
		</Chip>
	{/each}
</div>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-block: var(--space-2);
	}
</style>
