<script lang="ts">
	import type { CloseUpSound } from '#lib/core/workshop/close-up-kinds.ts';
	import { momentName } from '#lib/features/sound/sound-names.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * A sound pack playing: its recordings as they sound, loud where they are tall. A small card
	 * has room for the first, and a large one for them all.
	 */
	let { sounds }: { sounds: readonly CloseUpSound[] } = $props();

	const STEP = 5;
	const HEIGHT = 56;
	/** How far each has played: the one under way, one well on, and one still to come. */
	const PLAYED = [0.4, 1, 0];

	function bars(wave: readonly number[], from: number, to: number): string {
		return wave
			.slice(from, to)
			.map((level, i) => {
				const half = Math.max(0.5, (level / 100) * (HEIGHT / 2 - 2));
				return `M${(from + i + 0.5) * STEP} ${HEIGHT / 2 - half}v${half * 2}`;
			})
			.join('');
	}
	/** One we can't read is a flat line. */
	const waveOf = ({ wave }: CloseUpSound) => wave ?? Array.from({ length: 72 }, () => 0);
	const when = ({ moment, music, loop }: CloseUpSound) =>
		moment
			? momentName(moment)
			: music && music !== 'any'
				? t(`workshop.closeUp.music.${music}`)
				: loop
					? t('workshop.closeUp.loops')
					: '';
</script>

<div class="room">
	<div class="sounds">
		{#each sounds as sound, i (i)}
			{@const wave = waveOf(sound)}
			{@const played = Math.round(wave.length * PLAYED[i])}
			<div class="sound">
				<span class="name">{sound.name}</span><span class="when">{when(sound)}</span>
				<svg viewBox="0 0 {wave.length * STEP} {HEIGHT}">
					<path class="still" d={bars(wave, played, wave.length)} />
					<path d={bars(wave, 0, played)} />
				</svg>
			</div>
		{/each}
	</div>
</div>

<style>
	.room {
		position: absolute;
		inset: 0;
		container-type: size;
	}
	.sounds {
		display: grid;
		align-content: center;
		gap: 3cqh;
		box-sizing: border-box;
		height: 100%;
		padding: 3cqh 7cqw;
	}
	.sound {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 0 var(--space-2);
		/* A wide, low card keeps the whole wave in sight. */
		width: min(100%, 190cqh);
		margin-inline: auto;
		color: var(--on-surface);
	}
	.name {
		overflow: hidden;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name,
	.when {
		font-size: clamp(0.8rem, 4.2cqw, 1rem);
	}
	.when {
		color: var(--on-surface-muted);
		font-size: clamp(0.7rem, 3.4cqw, 0.85rem);
	}
	svg {
		grid-column: 1 / -1;
		width: 100%;
	}
	path {
		fill: none;
		stroke: var(--accent);
		stroke-width: 2.6;
		stroke-linecap: round;
	}
	.still {
		opacity: 0.3;
	}
	@container (max-height: 17rem) {
		.sound:nth-child(n + 2) {
			display: none;
		}
	}
</style>
