<script lang="ts">
	import { artPackId } from '#lib/core/art/art-pack.ts';
	import {
		CLOCK_COLORS,
		CLOCK_FORMAT,
		CLOCK_KIND,
		DEFAULT_CLOCK_COLORS,
		HAND_WIDTH,
		MAX_CLOCK_NAME,
		readClockFile,
		type ClockFile
	} from '#lib/core/nomination-clock/clock-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import type { ClockLook } from './clock-look.ts';
	import { facePicture, handPicture } from './clock-pictures.ts';
	import ClockPreview from './ClockPreview.svelte';
	import { nominationClocks } from './nomination-clocks.svelte.ts';

	/**
	 * Makes a nomination clock from a creator's own pictures (Trevor's pick, 2026-12-22: "A"), or
	 * changes one: its face and hand, the colours of what the app writes on them, and how the
	 * hand moves, beside the clock at work. Mount it only while open.
	 */
	interface Props {
		open: boolean;
		/** The clock to change; a new one when left out. */
		editing?: ClockFile;
		/** Called with the clock's id once it is in the Library. */
		onsaved?: (id: string) => void;
	}

	let { open = $bindable(), editing, onsaved }: Props = $props();

	const PICTURES = ['face', 'hand'] as const;
	const ACCEPT = 'image/png,image/jpeg,image/webp';

	// The clock as it was when the dialog opened: it is mounted afresh for each.
	// svelte-ignore state_referenced_locally
	const start = editing;
	let name = $state(start?.name ?? '');
	let colors = $state({ ...DEFAULT_CLOCK_COLORS, ...start?.colors });
	let ticks = $state(start?.ticks ?? false);
	let width = $state<number>(start?.hand.width ?? HAND_WIDTH.default);
	let face = $state.raw(start?.face);
	let hand = $state.raw(start?.hand);
	let busy = $state(false);
	let inputs = $state<Partial<Record<(typeof PICTURES)[number], HTMLInputElement>>>({});

	const look = $derived<ClockLook>({
		colors,
		...(ticks ? { ticks: true } : {}),
		...(face ? { face } : {}),
		...(hand ? { hand: { ...hand, width } } : {})
	});
	const clean = $derived(name.trim().replace(/\s+/g, ' '));
	const ready = $derived(!!clean && !!face && !!hand && !busy);

	async function picked(part: (typeof PICTURES)[number], event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		busy = true;
		try {
			if (part === 'face') face = await facePicture(file);
			else hand = { ...(await handPicture(file)), width };
		} catch {
			toast(t('nomination-clock.problem.unreadable'));
		} finally {
			busy = false;
		}
	}

	async function save() {
		if (!ready) return;
		const id = start?.id ?? artPackId(clean, Math.random().toString(36).slice(2, 6));
		const read = readClockFile({
			...start,
			...$state.snapshot(look),
			kind: CLOCK_KIND,
			format: CLOCK_FORMAT,
			ticks,
			id,
			name: clean
		});
		if (!read.ok) {
			toast(t(`nomination-clock.problem.${read.problem}`, { where: read.where ?? '' }));
			return;
		}
		try {
			await nominationClocks.add(read.clock);
		} catch {
			// Storage full or blocked: the dialog stays, so nothing made here is lost.
			toast(t('nomination-clock.problem.not-saved'));
			return;
		}
		open = false;
		toast(t('nomination-clock.saved', { name: read.clock.name }));
		onsaved?.(id);
	}
</script>

<Dialog
	bind:open
	title={editing ? t('nomination-clock.edit', { name: editing.name }) : t('nomination-clock.new')}
	size="full"
	asideColumn="minmax(0, 1fr)"
>
	{#snippet aside()}<div class="preview"><ClockPreview clock={look} /></div>{/snippet}
	<div class="rows" data-testid="clock-maker">
		<TextField label={t('nomination-clock.name')} bind:value={name} maxlength={MAX_CLOCK_NAME} />
		{#each PICTURES as part (part)}
			{@const src = part === 'face' ? face : hand?.picture}
			<SettingRow
				label={part === 'face' ? t('nomination-clock.face') : t('nomination-clock.hand')}
				description={part === 'face'
					? t('nomination-clock.faceHelp')
					: t('nomination-clock.handHelp')}
			>
				{#snippet control(labelId)}
					<span class="pick">
						<!-- Its room is kept while there is no picture, so choosing one moves nothing. -->
						<span class="thumb" data-part={part}
							>{#if src}<img {src} alt="" />{/if}</span
						>
						<Button
							icon="uploadFile"
							aria-describedby={labelId}
							disabled={busy}
							onclick={() => inputs[part]?.click()}>{t('nomination-clock.choose')}</Button
						>
						<input
							bind:this={inputs[part]}
							type="file"
							accept={ACCEPT}
							hidden
							onchange={(event) => picked(part, event)}
							data-testid="clock-{part}-file"
						/>
					</span>
				{/snippet}
			</SettingRow>
		{/each}
		<SettingSlider
			label={t('nomination-clock.handSize')}
			value={width}
			min={HAND_WIDTH.min}
			max={HAND_WIDTH.max}
			step={HAND_WIDTH.step}
			defaultValue={HAND_WIDTH.default}
			disabled={!hand}
			onChange={(next) => (width = next)}
		/>
		{#each CLOCK_COLORS as color (color)}
			<SettingColor
				label={t(`nomination-clock.color.${color}`)}
				value={colors[color]}
				custom={colors[color] !== DEFAULT_CLOCK_COLORS[color]}
				onChange={(value) => (colors[color] = value)}
				onReset={() => (colors[color] = DEFAULT_CLOCK_COLORS[color])}
			/>
		{/each}
		<SettingToggle
			label={t('nomination-clock.ticks')}
			checked={ticks}
			onChange={(on) => (ticks = on)}
		/>
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!ready} />
	{/snippet}
</Dialog>

<style>
	.preview {
		display: grid;
		align-items: center;
		block-size: 100%;
	}
	.rows {
		display: grid;
		align-content: start;
	}
	.pick {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.thumb {
		display: grid;
		place-items: center;
		inline-size: 4rem;
		block-size: 3rem;
	}
	.thumb img {
		max-inline-size: 100%;
		max-block-size: 100%;
	}
	.thumb[data-part='face'] img {
		block-size: 100%;
		aspect-ratio: 1;
		border-radius: 50%;
		object-fit: cover;
	}
</style>
