<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		soundsFor,
		MUSIC_SLOTS,
		withoutSounds,
		withRecordings,
		withTags,
		type PackSlot
	} from '#lib/core/sound/pack-edit.ts';
	import {
		readSoundPack,
		soundPackText,
		type PackRecording,
		type SoundPack
	} from '#lib/core/sound/sound-pack.ts';
	import { MOMENT_GROUPS, SOUND_MOMENTS, type MomentGroup } from '#lib/core/sound/soundboard.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { settingsDialog } from '#lib/features/settings/settings-dialog.svelte.ts';
	import { madeOwn } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import { recordingOf } from './pack-recording.ts';
	import { PackPlayer } from './pack-player.svelte.ts';
	import { momentGroupName, slotName } from './sound-names.svelte.ts';
	import SoundTagsDialog from './SoundTagsDialog.svelte';
	import { soundPacks } from './sound-packs.svelte.ts';

	/**
	 * A sound pack's editor (Trevor, 2026-12-22, "Build both"): every moment a pack can fill, with
	 * what it holds, so whoever makes the sounds hears each and sees what is missing. Add files
	 * puts each recording on the moment its name says; a row's own takes any file. Nothing
	 * changes in the pack until Confirm.
	 */
	interface Props {
		open?: boolean;
		pack: SoundPack;
	}
	let { open = $bindable(false), pack }: Props = $props();

	/** The pack as edited here, not kept until Confirm. */
	let draft = $state.raw<SoundPack>();
	const edited = $derived(draft ?? pack);
	const player = new PackPlayer();
	let problem = $state('');
	/** The row whose recordings are being tagged. */
	let tagging = $state<PackSlot>();
	let tagsOpen = $state(false);
	let busy = $state(false);
	let input: HTMLInputElement | undefined = $state();
	/** The row whose files are being picked; none for Add files. */
	let picking: PackSlot | undefined;
	/** Which of a row's recordings plays next, so each tap plays another. */
	const turns: Partial<Record<PackSlot, number>> = {};

	$effect(() => {
		if (!open) return;
		draft = undefined;
		problem = '';
		return () => player.stop();
	});
	$effect(() => {
		if (open) player.measure(edited.sounds);
	});

	type Group = MomentGroup | 'music' | 'other';
	const columns: readonly (readonly Group[])[] = [
		['everyone', 'other'],
		['player', 'app', 'music']
	];
	const slotsOf = (group: Group): readonly PackSlot[] =>
		group === 'other' ? ['other'] : group === 'music' ? MUSIC_SLOTS : MOMENT_GROUPS[group];
	const filled = $derived(
		SOUND_MOMENTS.filter((moment) => soundsFor(edited, moment).length > 0).length
	);

	function choose(slot?: PackSlot) {
		picking = slot;
		input?.click();
	}

	async function picked(event: Event) {
		const field = event.currentTarget as HTMLInputElement;
		const slot = picking;
		picking = undefined;
		const files = [...(field.files ?? [])];
		field.value = '';
		if (!files.length) return;
		problem = '';
		busy = true;
		try {
			const recordings: PackRecording[] = [];
			const skipped: string[] = [];
			for (const file of files) {
				const recording = await recordingOf(file);
				if (recording) recordings.push(recording);
				else skipped.push(file.name);
			}
			if (recordings.length) keep(withRecordings(edited, recordings, slot));
			if (skipped.length && !problem)
				problem = t('settings.soundPack.skipped', { names: skipped.join(', ') });
		} finally {
			busy = false;
		}
	}

	/** Takes the edit, unless the pack would no longer be one the app can use. */
	function keep(next: SoundPack) {
		const read = readSoundPack(next, soundPackText(next).length);
		if (read.ok) draft = next;
		else problem = t(`settings.soundPack.problem.${read.problem}`, { where: read.where ?? '' });
	}

	function hear(slot: PackSlot) {
		const sounds = soundsFor(edited, slot);
		const playing = sounds.find((sound) => sound.id === player.hearing);
		if (playing) return player.hear(playing);
		const turn = turns[slot] ?? 0;
		turns[slot] = turn + 1;
		player.hear(sounds[turn % sounds.length]);
	}

	async function save() {
		if (draft) {
			await soundPacks.add(draft);
			madeOwn('sound-pack', draft.id, `sound:${draft.id}`);
		}
		open = false;
	}

	/** Keeps the pack and opens the demo game, where its sounds play on this device. */
	async function tryIt() {
		busy = true;
		try {
			const { loadDemoGames } = await import('#lib/features/showcase/demo-games.ts');
			const { day } = await loadDemoGames(await loadOfficialData());
			await save();
			settingsDialog.open = false;
			soundPacks.trial = pack.id;
			await goto(resolve('/game/[gameId]', { gameId: day }));
		} catch (error) {
			reportError(error, { area: 'sound' });
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={pack.name} size="full">
	{#snippet headActions()}
		<CountBadge count={filled} total={SOUND_MOMENTS.length} testid="pack-filled" />
	{/snippet}
	<div class="tools">
		<Button icon="uploadFile" disabled={busy} onclick={() => choose()}>
			{t('settings.packEditor.add')}
		</Button>
		<Button icon="soundPlay" disabled={busy || !edited.sounds.length} onclick={tryIt}>
			{t('settings.packEditor.demo')}
		</Button>
		<input
			bind:this={input}
			type="file"
			accept="audio/*"
			multiple
			hidden
			onchange={picked}
			data-testid="pack-editor-files"
		/>
	</div>
	<!-- Always here, so the rows don't move when a file can't be used. -->
	<p class="problem" aria-live="polite">{problem || '\u00a0'}</p>
	<div class="groups" data-testid="pack-editor">
		{#each columns as column, c (c)}
			<div>
				{#each column as group, g (group)}
					<section>
						<SettingHeading
							first={g === 0}
							title={group === 'other' || group === 'music'
								? t(`settings.packEditor.${group}Group`)
								: momentGroupName(group)}
						/>
						<ul>
							{#each slotsOf(group) as slot (slot)}
								{@const sounds = soundsFor(edited, slot)}
								{@const hearing = sounds.some((sound) => sound.id === player.hearing)}
								{@const name = slotName(slot)}
								<li data-slot={slot}>
									<span class="what">
										<span class="name">{name}</span>
										<span class="muted"
											>{sounds.length
												? [
														t('settings.soundPack.read', { count: sounds.length }),
														player.length(sounds)
													]
														.filter(Boolean)
														.join(' · ')
												: t('settings.soundNone')}</span
										>
									</span>
									<IconButton
										icon={hearing ? 'soundStop' : 'soundPlay'}
										label={t(hearing ? 'workshop.stopSound' : 'workshop.playSound', { name })}
										disabled={!sounds.length}
										onclick={() => hear(slot)}
									/>
									<IconButton
										icon="tag"
										label={t('settings.packEditor.tags', { name })}
										disabled={!sounds.length}
										onclick={() => {
											tagging = slot;
											tagsOpen = true;
										}}
									/>
									<IconButton
										icon="uploadFile"
										label={t('settings.packEditor.choose', { name })}
										disabled={busy}
										onclick={() => choose(slot)}
									/>
									<DeleteButton
										label={t('settings.packEditor.remove', { name })}
										disabled={!sounds.length || sounds.length === edited.sounds.length}
										onclick={() => keep(withoutSounds(edited, slot))}
									/>
								</li>
							{/each}
						</ul>
					</section>
				{/each}
			</div>
		{/each}
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={busy} />
	{/snippet}
</Dialog>
<SoundTagsDialog
	bind:open={tagsOpen}
	sounds={tagging ? soundsFor(edited, tagging) : []}
	onConfirm={(tags) => keep(withTags(edited, tags))}
/>

<style>
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.problem {
		margin: var(--space-2) 0 0;
		min-height: 1.4em;
		color: var(--evil-text);
		overflow-wrap: anywhere;
	}
	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		align-items: start;
		gap: var(--space-5) var(--space-6);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap-target);
		border-bottom: var(--card-border);
	}
	.what {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.name {
		color: var(--heading);
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
