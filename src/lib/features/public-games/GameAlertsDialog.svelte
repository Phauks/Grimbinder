<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { APP_GAMES } from '#lib/core/data/games/app-games.ts';
	import type { PublicLanguage } from '#lib/core/sync/public-games.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { alertPush } from '#lib/features/friends/invite-push.svelte.ts';
	import { timeText } from '#lib/features/schedule/schedule-text.ts';
	import { scheduleTimes } from '#lib/features/schedule/schedule-when.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { dropGameAlert, loadGameAlert, saveGameAlert } from './game-alerts-api.ts';
	import { languageOptions } from './public-game-text.ts';

	/**
	 * Tell me when a public game opens (M173, Trevor, 2026-12-23): which games, languages, days
	 * and times. A dialog on a computer, a sheet on a phone.
	 */
	let {
		open = $bindable(false),
		startOn = false
	}: {
		open?: boolean;
		/** Opened to turn alerts on: its switch starts on, for Save to keep. */
		startOn?: boolean;
	} = $props();
	const wide = new MediaQuery('min-width: 56rem', true);

	/** The times offered at first, when most games are played. */
	const EVENING = { from: 18 * 60, until: 23 * 60 };
	let on = $state(false);
	let games = $state<string[]>([]);
	let languages = $state<PublicLanguage[]>([]);
	let days = $state<string[]>([]);
	let from = $state(String(EVENING.from));
	let until = $state(String(EVENING.until));
	let ready = $state(false);
	let saving = $state(false);

	// What the account keeps, each time it opens; the fields wait for it.
	$effect(() => {
		if (!open) return;
		ready = false;
		loadGameAlert().then(
			(kept) => {
				on = kept.on || (startOn && !alertPush.blocked);
				games = kept.alert?.games ?? [];
				languages = kept.alert?.languages ?? [];
				days = kept.alert?.days.map(String) ?? [];
				from = String(kept.alert?.from ?? EVENING.from);
				until = String(kept.alert?.until ?? EVENING.until);
				ready = true;
			},
			(e: unknown) => {
				open = false;
				toast(t('public-games.alerts.failed'), errorMessage(e));
			}
		);
	});

	/** Monday first; 3 January 2000 was one. */
	const dayOptions = Array.from({ length: 7 }, (_, i) => ({
		value: String((i + 1) % 7),
		label: intl.date(new Date(2000, 0, 3 + i), { weekday: 'long' })
	}));
	const times = scheduleTimes().map((m) => ({ value: String(m), label: timeText(m) }));

	function turn(next: boolean) {
		// Off again, with why: this device can't be told anything with the app closed.
		if (next && alertPush.blocked) toast(t(`settings.callTownPush.${alertPush.blocked}`));
		else on = next;
	}

	async function save() {
		saving = true;
		try {
			if (!on) await dropGameAlert();
			else if (
				!(await saveGameAlert({
					games,
					languages,
					days: days.map(Number),
					from: Number(from),
					until: Number(until),
					zone: Intl.DateTimeFormat().resolvedOptions().timeZone
				}))
			) {
				toast(
					t(
						alertPush.blocked
							? `settings.callTownPush.${alertPush.blocked}`
							: 'public-games.alerts.failed'
					)
				);
				return;
			}
			open = false;
			toast(t(on ? 'public-games.alerts.on' : 'public-games.alerts.off'));
		} catch (e) {
			toast(t('public-games.alerts.failed'), errorMessage(e));
		} finally {
			saving = false;
		}
	}
</script>

{#snippet form()}
	<div class="form">
		<Toggle label={t('public-games.alerts.tell')} checked={on} disabled={!ready} onChange={turn} />
		<Select
			label={t('public-games.alerts.games')}
			multiple
			values={games}
			options={APP_GAMES.map((r) => ({ value: r.id, label: r.name }))}
			placeholder={t('public-games.alerts.anyGame')}
			disabled={!on || !ready}
			onValuesChange={(v) => (games = v)}
		/>
		<Select
			label={t('public-games.alerts.languages')}
			multiple
			values={languages}
			options={languageOptions()}
			placeholder={t('public-games.anyLanguage')}
			disabled={!on || !ready}
			onValuesChange={(v) => (languages = v)}
		/>
		<Select
			label={t('public-games.alerts.days')}
			multiple
			values={days}
			options={dayOptions}
			placeholder={t('public-games.alerts.anyDay')}
			disabled={!on || !ready}
			onValuesChange={(v) => (days = v)}
		/>
		<div class="pair">
			<Select
				label={t('public-games.alerts.from')}
				value={from}
				options={times}
				disabled={!on || !ready}
				onChange={(v) => (from = v)}
			/>
			<Select
				label={t('public-games.alerts.until')}
				value={until}
				options={times}
				disabled={!on || !ready}
				onChange={(v) => (until = v)}
			/>
		</div>
	</div>
{/snippet}

{#snippet buttons()}
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={save}
		disabled={!ready || saving}
		confirmLabel={t('common.save')}
		confirmIcon="save"
	/>
{/snippet}

{#if wide.current}
	<Dialog bind:open title={t('public-games.alerts')}>
		{@render form()}
		{#snippet actions()}{@render buttons()}{/snippet}
	</Dialog>
{:else}
	<BottomSheet bind:open title={t('public-games.alerts')}>
		{@render form()}
		<div class="sheet-actions">{@render buttons()}</div>
	</BottomSheet>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.sheet-actions {
		padding-block-start: var(--space-4);
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}
</style>
