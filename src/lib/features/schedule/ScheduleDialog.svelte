<script lang="ts" module>
	/** What a new game starts from, such as the night a group's poll picked. */
	export interface ScheduleStart {
		at?: number;
		games?: string[];
	}
</script>

<script lang="ts">
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		MAX_SCHEDULE_ABOUT,
		MAX_SCHEDULE_GAMES,
		MAX_SCHEDULE_NAME,
		MAX_SCHEDULE_PLACE,
		MAX_SCHEDULE_SEATS,
		MIN_SCHEDULE_SEATS,
		PUBLIC_VISIBILITY,
		SCHEDULE_LOCATIONS,
		SCHEDULE_REPEATS,
		draftOf,
		type ScheduleDraft,
		type ScheduleView
	} from '#lib/core/schedule/schedule.ts';
	import { PUBLIC_TAGS, type PublicTag } from '#lib/core/sync/public-games.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { gameOptions } from '#lib/features/modes/game-choice.ts';
	import { tagText } from '#lib/features/public-games/public-game-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { scheduleApi, scheduleGame } from './schedule-api.ts';
	import { dayText, refusedText, timeText } from './schedule-text.ts';
	import {
		dayKey,
		defaultStart,
		partsOf,
		scheduleDays,
		scheduleTimes,
		startOf
	} from './schedule-when.ts';

	/**
	 * Schedule a game (plan M117; Trevor, 2026-12-18, option B, with his changes: Host for
	 * Storyteller, several games, tags as public games have, When apart from Where, and
	 * Visibility one drop-down of Public and the poster's groups). A Dialog on a computer, a
	 * sheet on a phone. With `editing`, it changes that game.
	 */
	let {
		open = $bindable(false),
		editing,
		shownIn,
		start,
		onSaved
	}: {
		open?: boolean;
		editing?: ScheduleView;
		/** Where a new game shows at first: Public, or a group's code from that group's page. */
		shownIn?: string;
		start?: ScheduleStart;
		onSaved?: (id: string) => void;
	} = $props();

	const wide = new MediaQuery('min-width: 56rem', true);

	function fresh(): ScheduleDraft {
		return {
			name: '',
			games: start?.games ?? [MAIN_GAME.id],
			host: 'me',
			about: '',
			tags: [],
			at: start?.at ?? defaultStart(Date.now()),
			repeats: 'never',
			seats: 12,
			location: 'online',
			place: '',
			visibility: shownIn ? [shownIn] : []
		};
	}

	let draft = $state<ScheduleDraft>(fresh());
	let day = $state('');
	let minutes = $state(0);
	let saving = $state(false);
	let now = $state(Date.now());

	// Each time it opens: the game being edited, or a new one.
	$effect(() => {
		if (!open) return;
		const next = editing ? draftOf(editing) : fresh();
		untrack(() => {
			void groups.load();
			now = Date.now();
			draft = next;
			({ day, minutes } = partsOf(next.at));
		});
	});

	/** Hosted by someone other than the poster: only they can give it up. */
	const otherHost = $derived(
		!!editing?.host && editing.host.id !== editing.postedBy.id && draft.host === 'needed'
	);

	const days = $derived(scheduleDays(now));
	const dayOptions = $derived.by(() => {
		const options = days.map((d, i) => ({ value: dayKey(d), label: dayText(d, i) }));
		// An edited game's day may be before today's list (it is on now).
		if (day && !options.some((o) => o.value === day)) options.unshift({ value: day, label: day });
		return options;
	});
	const timeOptions = scheduleTimes().map((m) => ({ value: String(m), label: timeText(m) }));
	const games = $derived(gameOptions());
	const repeatOptions = SCHEDULE_REPEATS.map((r) => ({
		value: r,
		label: t(`schedule.repeat.${r}`)
	}));
	const locationOptions = SCHEDULE_LOCATIONS.map((l) => ({
		value: l,
		label: t(`schedule.location.${l}`)
	}));
	const hostOptions = $derived(
		otherHost
			? [{ value: 'needed', label: t('schedule.hostOther') }]
			: [
					{ value: 'me', label: t('schedule.hostMe') },
					{ value: 'needed', label: t('schedule.hostNeeded') }
				]
	);
	/** The groups this account is in, not those it only asked to join. */
	const member = $derived((groups.data ?? []).filter((g) => !g.pending));
	const visibilityOptions = $derived([
		{ value: PUBLIC_VISIBILITY, label: t('schedule.public') },
		...member.map((g) => ({ value: g.code, label: g.name })),
		// A group the game shows in that this account isn't in now.
		...draft.visibility
			.filter((v) => v !== PUBLIC_VISIBILITY && !member.some((g) => g.code === v))
			.map((v) => ({ value: v, label: v }))
	]);

	function toggleTag(tag: PublicTag) {
		const tags = draft.tags.includes(tag)
			? draft.tags.filter((x) => x !== tag)
			: [...draft.tags, tag];
		draft.tags = PUBLIC_TAGS.filter((x) => tags.includes(x));
	}

	const ready = $derived(draft.name.trim().length > 0 && draft.games.length > 0 && !!day);

	async function save() {
		if (!ready || saving) return;
		saving = true;
		const sent: ScheduleDraft = {
			...$state.snapshot(draft),
			name: draft.name.trim(),
			about: draft.about.trim(),
			place: draft.location === 'online' ? '' : draft.place.trim(),
			at: startOf(day, minutes),
			zone: Intl.DateTimeFormat().resolvedOptions().timeZone
		};
		try {
			const answer = editing ? await scheduleApi.edit(editing.id, sent) : await scheduleGame(sent);
			if (!answer.ok) {
				toast(refusedText(answer));
				return;
			}
			open = false;
			onSaved?.(answer.id);
		} catch (e) {
			toast(e instanceof AccountApiError ? e.message : t('schedule.loadFailed'));
		} finally {
			saving = false;
		}
	}

	const title = $derived(t(editing ? 'schedule.editGame' : 'schedule.scheduleGame'));
</script>

{#snippet form()}
	<div class="form" data-testid="schedule-form">
		<section>
			<h3>{t('schedule.game')}</h3>
			<TextField
				label={t('schedule.name')}
				bind:value={draft.name}
				maxlength={MAX_SCHEDULE_NAME}
				testid="schedule-name"
			/>
			<Select
				label={t('schedule.games')}
				multiple
				values={draft.games}
				options={games}
				placeholder={t('schedule.pickGames')}
				onValuesChange={(v) => (draft.games = v.slice(0, MAX_SCHEDULE_GAMES))}
			/>
			<div class="pair">
				<Select
					label={t('schedule.host')}
					value={otherHost ? 'needed' : draft.host}
					options={hostOptions}
					disabled={otherHost}
					onChange={(v) => (draft.host = v === 'me' ? 'me' : 'needed')}
				/>
				<NumberSelect
					label={t('schedule.seats')}
					value={draft.seats}
					min={MIN_SCHEDULE_SEATS}
					max={MAX_SCHEDULE_SEATS}
					onchange={(v) => (draft.seats = v)}
				/>
			</div>
			<TextField
				label={t('schedule.about')}
				multiline
				rows={3}
				bind:value={draft.about}
				maxlength={MAX_SCHEDULE_ABOUT}
			/>
			<fieldset class="tag-pick">
				<legend>{t('schedule.tags')}</legend>
				{#each PUBLIC_TAGS as tag (tag)}<Chip
						pressed={draft.tags.includes(tag)}
						onclick={() => toggleTag(tag)}>{tagText(tag)}</Chip
					>{/each}
			</fieldset>
		</section>
		<div class="column">
			<section>
				<h3>{t('schedule.when')}</h3>
				<div class="pair">
					<Select
						label={t('schedule.date')}
						value={day}
						options={dayOptions}
						onChange={(v) => (day = v)}
					/>
					<Select
						label={t('schedule.time')}
						value={String(minutes)}
						options={timeOptions}
						onChange={(v) => (minutes = Number(v))}
					/>
				</div>
				<Select
					label={t('schedule.repeats')}
					value={draft.repeats}
					options={repeatOptions}
					onChange={(v) => (draft.repeats = v)}
				/>
			</section>
			<section>
				<h3>{t('schedule.where')}</h3>
				<div class="pair">
					<Select
						label={t('schedule.location')}
						value={draft.location}
						options={locationOptions}
						onChange={(v) => (draft.location = v)}
					/>
					<TextField
						label={t('schedule.place')}
						bind:value={draft.place}
						maxlength={MAX_SCHEDULE_PLACE}
						disabled={draft.location === 'online'}
					/>
				</div>
				<Select
					label={t('schedule.visibility')}
					multiple
					values={draft.visibility}
					options={visibilityOptions}
					placeholder={t('schedule.linkOnly')}
					onValuesChange={(v) => (draft.visibility = v)}
				/>
			</section>
		</div>
	</div>
{/snippet}

{#snippet buttons()}
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={save}
		disabled={!ready || saving}
		confirmLabel={t(editing ? 'common.save' : 'schedule.scheduleConfirm')}
		confirmIcon={editing ? 'save' : 'add'}
	/>
{/snippet}

{#if wide.current}
	<Dialog bind:open {title} size="wide" scroll>
		{@render form()}
		{#snippet actions()}{@render buttons()}{/snippet}
	</Dialog>
{:else}
	<BottomSheet bind:open {title} height="92dvh">
		{@render form()}
		<div class="sheet-actions">{@render buttons()}</div>
	</BottomSheet>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-5, 2rem);
	}
	@media (min-width: 56rem) {
		.form {
			grid-template-columns: 1fr 1fr;
		}
	}
	.column {
		display: grid;
		align-content: start;
		gap: var(--space-5, 2rem);
	}
	section {
		display: grid;
		align-content: start;
		gap: var(--space-3);
	}
	h3 {
		margin: 0;
		font-family: var(--font-heading);
		color: var(--heading);
		font-size: 1rem;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}
	.tag-pick {
		border: 0;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.tag-pick legend {
		padding: 0 0 var(--space-1);
		color: var(--on-surface-muted);
		font-family: var(--font-heading);
	}
	.sheet-actions {
		padding-block-start: var(--space-4);
	}
</style>
