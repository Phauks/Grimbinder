<script lang="ts">
	import { artPackId } from '#lib/core/art/art-pack.ts';
	import {
		CLOCK_COLORS,
		CLOCK_FORMAT,
		CLOCK_KIND,
		CLOCK_MARKS,
		CLOCK_RIMS,
		CLOCK_SOUNDS,
		DEFAULT_CLOCK_COLORS,
		HAND_WIDTH,
		MAX_CLOCK_NAME,
		SCENE_NEEDS,
		SCENE_STAGES,
		isClockSound,
		readClockFile,
		type ClockFile,
		type ClockScene,
		type ClockSound,
		type StretchedPicture
	} from '#lib/core/nomination-clock/clock-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { recordingOf } from '#lib/features/sound/pack-recording.ts';
	import { PackPlayer } from '#lib/features/sound/pack-player.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import type { ClockLook } from './clock-look.ts';
	import {
		behindPicture,
		enoughPicture,
		facePicture,
		handPicture,
		markPicture,
		platePicture,
		stagePicture
	} from './clock-pictures.ts';
	import ClockPartRow from './ClockPartRow.svelte';
	import ClockPreview from './ClockPreview.svelte';
	import { nominationClocks } from './nomination-clocks.svelte.ts';

	/**
	 * Makes a nomination clock from a creator's own pictures (Trevor's pick, 2026-12-22: "A"), or
	 * changes one: its face and hand, the colours of what the app writes on them, how the hand
	 * moves, and the parts it may leave to the app ("Both, A first": what is behind it, the name
	 * plate, a face for enough votes, the seats' marks, two sounds), beside the clock at work. Or
	 * a scene in the clock's place, with a picture for each stage of the vote.
	 * Mount it only while open.
	 */
	interface Props {
		open: boolean;
		/** The clock to change; a new one when left out. */
		editing?: ClockFile;
		/** Called with the clock's id once it is in the Library. */
		onsaved?: (id: string) => void;
	}

	let { open = $bindable(), editing, onsaved }: Props = $props();

	/** The colours the maker sets: the clock's own, then those of its plate and its second face. */
	const COLORS = [...CLOCK_COLORS, 'plate', 'enough'] as const;
	const defaultColor = (color: (typeof COLORS)[number]) =>
		DEFAULT_CLOCK_COLORS[color === 'plate' || color === 'enough' ? 'numbers' : color];
	const RIMS = ['lines', ...CLOCK_RIMS] as const;
	const STYLES = ['clock', 'scene'] as const;
	/** How far the preview's count is at each stage of a scene (SCENE_STAGES). */
	const STAGE_IN_PREVIEW = [0, 3, 4, 6];
	const ENOUGH_IN_PREVIEW = STAGE_IN_PREVIEW[3];

	// The clock as it was when the dialog opened: it is mounted afresh for each.
	// svelte-ignore state_referenced_locally
	const start = editing;
	let name = $state(start?.name ?? '');
	let colors = $state({
		...DEFAULT_CLOCK_COLORS,
		...start?.colors,
		plate: start?.plate?.text ?? DEFAULT_CLOCK_COLORS.numbers,
		enough: start?.enough?.numbers ?? DEFAULT_CLOCK_COLORS.numbers
	});
	let style = $state<'clock' | 'scene'>(start?.scene ? 'scene' : 'clock');
	let scene = $state.raw<Partial<ClockScene>>(start?.scene ?? {});
	let ticks = $state(start?.ticks ?? false);
	let rim = $state<(typeof RIMS)[number]>(start?.rim ?? 'lines');
	let width = $state<number>(start?.hand?.width ?? HAND_WIDTH.default);
	let face = $state.raw(start?.face);
	let hand = $state.raw<StretchedPicture | undefined>(start?.hand);
	let behind = $state.raw(start?.behind);
	let plate = $state.raw<StretchedPicture | undefined>(start?.plate);
	let enough = $state.raw(start?.enough?.face);
	let marks = $state.raw(start?.marks ?? {});
	let sounds = $state.raw(start?.sounds ?? {});
	let busy = $state(false);
	/** Where the preview's count is. */
	let counted = $state(5);
	const player = new PackPlayer();
	$effect(() => () => player.stop());

	const parts = $derived<ClockLook>({
		colors: { numbers: colors.numbers, marks: colors.marks, counted: colors.counted },
		...(ticks ? { ticks: true } : {}),
		...(rim === 'lines' ? {} : { rim }),
		...(face ? { face } : {}),
		...(hand ? { hand: { ...hand, width } } : {}),
		...(behind ? { behind } : {}),
		...(plate ? { plate: { ...plate, text: colors.plate } } : {}),
		...(enough ? { enough: { face: enough, numbers: colors.enough } } : {})
	});
	const look = $derived<ClockLook>({ ...(style === 'scene' ? { scene } : parts), marks, sounds });
	const clean = $derived(name.trim().replace(/\s+/g, ' '));
	const drawn = $derived(
		style === 'scene' ? SCENE_NEEDS.every((stage) => scene[stage]) : !!face && !!hand
	);
	const ready = $derived(!!clean && drawn && !busy);

	/** Reads a picked file, and says so when it can't be used. */
	async function take(read: () => Promise<void>) {
		busy = true;
		try {
			await read();
		} catch {
			toast(t('nomination-clock.problem.unreadable'));
		} finally {
			busy = false;
		}
	}

	async function takeSound(sound: ClockSound, file: File) {
		busy = true;
		const audio = (await recordingOf(file))?.audio;
		busy = false;
		if (isClockSound(audio)) sounds = { ...sounds, [sound]: audio };
		else toast(t('nomination-clock.problem.bad-sound', { where: file.name }));
	}

	const without = <K extends string>(held: Partial<Record<K, string>>, part: K) =>
		({ ...held, [part]: undefined }) as Partial<Record<K, string>>;

	async function save() {
		if (!ready) return;
		const id = start?.id ?? artPackId(clean, Math.random().toString(36).slice(2, 6));
		const read = readClockFile({
			author: start?.author,
			about: start?.about,
			...$state.snapshot(look),
			kind: CLOCK_KIND,
			format: CLOCK_FORMAT,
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
	{#snippet aside()}<div class="preview"><ClockPreview clock={look} bind:counted /></div>{/snippet}
	<div class="rows" data-testid="clock-maker">
		<TextField label={t('nomination-clock.name')} bind:value={name} maxlength={MAX_CLOCK_NAME} />
		<SettingRow label={t('nomination-clock.style')} layout="stacked">
			{#snippet control(labelId)}
				<ChoiceGroup
					label={t('nomination-clock.style')}
					labelledBy={labelId}
					layout="joined"
					value={style}
					options={STYLES.map((value) => ({ value, label: t(`nomination-clock.style.${value}`) }))}
					onChange={(next) => (style = next)}
				/>
			{/snippet}
		</SettingRow>
		{#if style === 'scene'}
			<SettingHeading title={t('nomination-clock.part.scene')} />
			{#each SCENE_STAGES as stage, i (stage)}
				<ClockPartRow
					part={stage === 'enough' ? 'enough-stage' : stage}
					label={t(`nomination-clock.stage.${stage}`)}
					picture={scene[stage]}
					disabled={busy}
					onpick={(file) =>
						take(async () => {
							const picture = await stagePicture(file);
							scene = { ...scene, [stage]: picture };
							counted = STAGE_IN_PREVIEW[i];
						})}
					onremove={(SCENE_NEEDS as readonly string[]).includes(stage)
						? undefined
						: () => (scene = without(scene, stage))}
				/>
			{/each}
		{:else}
			<SettingHeading title={t('nomination-clock.part.clock')} />
			<ClockPartRow
				part="face"
				label={t('nomination-clock.face')}
				description={t('nomination-clock.faceHelp')}
				picture={face}
				round
				disabled={busy}
				onpick={(file) => take(async () => void (face = await facePicture(file)))}
			/>
			<ClockPartRow
				part="hand"
				label={t('nomination-clock.hand')}
				description={t('nomination-clock.handHelp')}
				picture={hand?.picture}
				disabled={busy}
				onpick={(file) => take(async () => void (hand = await handPicture(file)))}
			/>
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
			<SettingToggle
				label={t('nomination-clock.ticks')}
				checked={ticks}
				onChange={(on) => (ticks = on)}
			/>
			<SettingRow label={t('nomination-clock.rim')} layout="stacked">
				{#snippet control(labelId)}
					<ChoiceGroup
						label={t('nomination-clock.rim')}
						labelledBy={labelId}
						layout="joined"
						value={rim}
						options={RIMS.map((value) => ({ value, label: t(`nomination-clock.rim.${value}`) }))}
						onChange={(next) => (rim = next)}
					/>
				{/snippet}
			</SettingRow>
			<ClockPartRow
				part="behind"
				label={t('nomination-clock.behind')}
				description={t('nomination-clock.behindHelp')}
				picture={behind}
				disabled={busy}
				onpick={(file) => take(async () => void (behind = await behindPicture(file)))}
				onremove={() => (behind = undefined)}
			/>
			<ClockPartRow
				part="plate"
				label={t('nomination-clock.plate')}
				description={t('nomination-clock.plateHelp')}
				picture={plate?.picture}
				disabled={busy}
				onpick={(file) => take(async () => void (plate = await platePicture(file)))}
				onremove={() => (plate = undefined)}
			/>
			<ClockPartRow
				part="enough"
				label={t('nomination-clock.enough')}
				description={t('nomination-clock.enoughHelp')}
				picture={enough}
				round
				disabled={busy}
				onpick={(file) =>
					take(async () => {
						enough = await enoughPicture(file);
						// The preview goes to where it shows.
						counted = ENOUGH_IN_PREVIEW;
					})}
				onremove={() => (enough = undefined)}
			/>
			<SettingHeading title={t('nomination-clock.part.colors')} />
			{#each COLORS as color (color)}
				<SettingColor
					label={t(`nomination-clock.color.${color}`)}
					value={colors[color]}
					custom={colors[color] !== defaultColor(color)}
					disabled={(color === 'plate' && !plate) || (color === 'enough' && !enough)}
					onChange={(value) => (colors[color] = value)}
					onReset={() => (colors[color] = defaultColor(color))}
				/>
			{/each}
		{/if}
		<SettingHeading title={t('nomination-clock.part.seats')} />
		{#each CLOCK_MARKS as mark (mark)}
			<ClockPartRow
				part={mark}
				label={t(`nomination-clock.mark.${mark}`)}
				picture={marks[mark]}
				disabled={busy}
				onpick={(file) =>
					take(async () => {
						const picture = await markPicture(file);
						marks = { ...marks, [mark]: picture };
					})}
				onremove={() => (marks = without(marks, mark))}
			/>
		{/each}
		<SettingHeading title={t('nomination-clock.part.sounds')} />
		{#each CLOCK_SOUNDS as sound (sound)}
			{@const label = t(`nomination-clock.sound.${sound}`)}
			{@const audio = sounds[sound]}
			{@const hearing = player.hearing === sound}
			<ClockPartRow
				part="{sound}-sound"
				{label}
				sound
				held={!!audio}
				disabled={busy}
				onpick={(file) => takeSound(sound, file)}
				onremove={() => {
					player.stop();
					sounds = without(sounds, sound);
				}}
			>
				{#snippet shown()}<IconButton
						icon={hearing ? 'soundStop' : 'soundPlay'}
						label={t(hearing ? 'workshop.stopSound' : 'workshop.playSound', { name: label })}
						disabled={!audio}
						onclick={() => audio && player.hear({ id: sound, name: label, audio })}
					/>{/snippet}
			</ClockPartRow>
		{/each}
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
</style>
