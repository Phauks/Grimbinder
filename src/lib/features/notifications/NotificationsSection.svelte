<script lang="ts">
	import { untrack } from 'svelte';
	import type { GameAlert } from '#lib/core/sync/game-alerts.ts';
	import type { ScheduleReminder, ScheduleSummary } from '#lib/core/schedule/schedule.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import {
		alertPush,
		groupPush,
		invitePush,
		messagePush,
		rulingPush,
		schedulePush
	} from '#lib/features/friends/invite-push.svelte.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { chatTitle } from '#lib/features/messages/chat-view.ts';
	import { messages } from '#lib/features/messages/messages.svelte.ts';
	import {
		dropGameAlert,
		loadGameAlert,
		saveGameAlert
	} from '#lib/features/public-games/game-alerts-api.ts';
	import GameAlertsDialog from '#lib/features/public-games/GameAlertsDialog.svelte';
	import { pushBlockedNote } from '#lib/features/push/blocked-note.ts';
	import {
		switchChoice,
		switchInvitePush,
		switchRoomPush,
		switchRulingPush
	} from '#lib/features/push/switch.ts';
	import { callTownPush, slowGamePush } from '#lib/features/room/call-town-push.svelte.ts';
	import { rulings } from '#lib/features/rulings/rulings.svelte.ts';
	import WhoCanAsk from '#lib/features/rulings/WhoCanAsk.svelte';
	import ReminderSelect from '#lib/features/schedule/ReminderSelect.svelte';
	import { myScheduled, setReminder } from '#lib/features/schedule/schedule-api.ts';
	import { refusedText, whenText } from '#lib/features/schedule/schedule-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import NotifyRow from './NotifyRow.svelte';
	import NotifyTable from './NotifyTable.svelte';

	/**
	 * Every notification in one place (Trevor, 2026-12-28: "Unify notifications to single area",
	 * picked B: one screen, with what has several behind a gear and a count). The switches also
	 * stay where their features are; both run features/push/switch.ts.
	 */
	const signedIn = $derived(account.status === 'signed-in');
	const blocked = $derived(callTownPush.blocked);
	const note = $derived(
		pushBlockedNote(blocked) ??
			(account.status === 'signed-out'
				? t('notifications.signIn')
				: account.status === 'offline'
					? t('notifications.offline')
					: undefined)
	);

	/** Drawn out of sight too, by Settings' search: nothing is asked of the server there. */
	let shown = $state(false);
	const watch = (node: HTMLElement) => {
		shown = !node.closest('[hidden]');
	};

	/** The account's game alert; undefined until read. */
	let alert = $state.raw<GameAlert | null>();
	/** The account's scheduled games still ahead; undefined until read. */
	let scheduled = $state.raw<ScheduleSummary[]>();
	let now = $state(Date.now());

	async function readAlert(): Promise<void> {
		try {
			alert = (await loadGameAlert()).alert;
		} catch {
			// Offline: left unread, its tick disabled.
		}
	}
	async function readScheduled(): Promise<void> {
		try {
			const games = await myScheduled();
			now = Date.now();
			scheduled = games.filter(
				({ at, cancelled, role }) => at > now && !cancelled && role !== 'not' && role !== 'declined'
			);
		} catch {
			// Offline: left unread.
		}
	}

	$effect(() => {
		if (!shown || !signedIn) return;
		untrack(() => {
			for (const push of [invitePush, groupPush, messagePush, rulingPush, schedulePush])
				void push.refresh();
			void groups.load();
			void messages.load();
			void rulings.load();
			void readAlert();
			void readScheduled();
		});
	});

	const myGroups = $derived(signedIn ? groups.data?.filter((group) => !group.pending) : undefined);
	const chats = $derived(
		signedIn
			? messages.chats?.filter((chat) => !chat.notJoined && chat.closed !== 'off')
			: undefined
	);

	/** How many of a list are on, once it is read. */
	function tally<T>(list: readonly T[] | undefined, isOn: (item: T) => boolean) {
		return list ? { on: list.filter(isOn).length, of: list.length } : null;
	}

	const agreed = $derived(
		!!rulings.data?.friends ||
			!!rulings.data?.public ||
			!!rulings.data?.groups.some((group) => group.on)
	);

	let open = $state<'alerts' | 'rulings' | 'reminders' | 'groups' | 'messages'>();
	let alertsOpen = $state(false);
	let startAlerts = $state(false);
	function openAlerts(start: boolean): void {
		startAlerts = start;
		alertsOpen = true;
	}
	// Saved or not, read again once its dialog closes.
	let wasOpen = false;
	$effect(() => {
		if (wasOpen && !alertsOpen) untrack(() => void readAlert());
		wasOpen = alertsOpen;
	});

	async function switchAlerts(on: boolean): Promise<void> {
		try {
			if (!on) {
				await dropGameAlert();
				alert = null;
			} else if (!alert) openAlerts(true);
			else if (!(await saveGameAlert(alert)))
				toast(
					alertPush.blocked
						? t(`settings.callTownPush.${alertPush.blocked}`)
						: t('public-games.alerts.failed')
				);
		} catch (e) {
			toast(t('public-games.alerts.failed'), errorMessage(e));
		}
	}

	async function remind(id: string, minutes: ScheduleReminder): Promise<void> {
		try {
			const answer = await setReminder(id, minutes);
			if (!answer) {
				if (!schedulePush.blocked) toast(t('friends.pushFailed'));
			} else if (!answer.ok) toast(refusedText(answer));
		} catch (e) {
			toast(t('friends.failed'), errorMessage(e));
		}
		await readScheduled();
	}

	const closer = (name: typeof open) => ({
		get: () => open === name,
		set: (next: boolean) => void (open = next ? name : undefined)
	});
	const rulingsDialog = closer('rulings');
	const remindersDialog = closer('reminders');
	const groupsDialog = closer('groups');
	const messagesDialog = closer('messages');
</script>

<div data-testid="notifications" {@attach watch}>
	<NotifyTable {note}>
		<SettingHeading title={t('notifications.games')} />
		<NotifyRow
			label={t('room.callTown')}
			testid="notify-call-town"
			checked={callTownPush.on}
			disabled={!!blocked}
			onChange={(on) => switchRoomPush(callTownPush, on)}
		/>
		<NotifyRow
			label={t('notifications.slow')}
			testid="notify-slow"
			checked={slowGamePush.on}
			disabled={!!blocked}
			onChange={(on) => switchRoomPush(slowGamePush, on)}
		/>
		<NotifyRow
			label={t('notifications.invites')}
			testid="notify-invites"
			checked={signedIn && invitePush.on}
			disabled={!!blocked || !signedIn}
			onChange={switchInvitePush}
		/>
		<NotifyRow
			label={t('notifications.publicGames')}
			testid="notify-public"
			checked={signedIn && !!alert && alertPush.on}
			disabled={!!blocked || !signedIn || alert === undefined}
			onChange={switchAlerts}
			gear={t('public-games.alerts')}
			gearDisabled={!signedIn}
			onGear={() => openAlerts(false)}
		/>
		<NotifyRow
			label={t('notifications.rulings')}
			testid="notify-rulings"
			checked={signedIn && rulingPush.on}
			disabled={!!blocked || !signedIn || (!agreed && !rulingPush.on)}
			onChange={switchRulingPush}
			gear={t('rulings.who')}
			gearDisabled={!signedIn}
			onGear={() => (open = 'rulings')}
		/>
		<NotifyRow
			label={t('notifications.reminders')}
			testid="notify-reminders"
			tally={tally(signedIn ? scheduled : undefined, (game) => !!game.remind)}
			gear={t('notifications.chooseReminders')}
			gearDisabled={!signedIn}
			onGear={() => (open = 'reminders')}
		/>
		<SettingHeading title={t('notifications.social')} />
		<NotifyRow
			label={t('notifications.groups')}
			testid="notify-groups"
			tally={tally(myGroups, (group) => groupPush.on && !!group.notify)}
			gear={t('notifications.chooseGroups')}
			gearDisabled={!signedIn}
			onGear={() => (open = 'groups')}
		/>
		<NotifyRow
			label={t('messages.title')}
			testid="notify-messages"
			tally={tally(chats, (chat) => messagePush.on && !!chat.notify)}
			gear={t('notifications.chooseChats')}
			gearDisabled={!signedIn}
			onGear={() => (open = 'messages')}
		/>
	</NotifyTable>
</div>

{#if shown}
	<GameAlertsDialog bind:open={alertsOpen} startOn={startAlerts} />

	<Dialog bind:open={rulingsDialog.get, rulingsDialog.set} title={t('rulings.who')}>
		<WhoCanAsk />
	</Dialog>

	<Dialog bind:open={remindersDialog.get, remindersDialog.set} title={t('notifications.reminders')}>
		{#each scheduled ?? [] as game (game.id)}
			<SettingRow label={game.name} description={whenText(game.at)}>
				{#snippet control()}
					<ReminderSelect
						label={t('notifications.remindFor', { name: game.name })}
						hideLabel
						value={game.remind}
						at={game.at}
						{now}
						disabled={!!schedulePush.blocked && !game.remind}
						onChange={(minutes) => void remind(game.id, minutes)}
					/>
				{/snippet}
			</SettingRow>
		{:else}
			{#if scheduled}<NoneState icon="calendarAdd" text={t('none.games')} />{/if}
		{/each}
	</Dialog>

	<Dialog bind:open={groupsDialog.get, groupsDialog.set} title={t('notifications.groups')}>
		<NotifyTable note={pushBlockedNote(blocked)}>
			{#each myGroups ?? [] as group (group.code)}
				<NotifyRow
					label={group.name}
					checked={groupPush.on && !!group.notify}
					disabled={!!blocked}
					onChange={(on) =>
						switchChoice(
							groupPush,
							on,
							(next) => groups.notify(group.code, next),
							() => !!groups.data?.some((other) => other.notify)
						)}
				/>
			{:else}
				{#if myGroups}<NoneState icon="groups" text={t('none.groups')} />{/if}
			{/each}
		</NotifyTable>
	</Dialog>

	<Dialog bind:open={messagesDialog.get, messagesDialog.set} title={t('messages.title')}>
		<NotifyTable note={pushBlockedNote(blocked)}>
			{#each chats ?? [] as chat (chat.id)}
				<NotifyRow
					label={chatTitle(chat)}
					checked={messagePush.on && !!chat.notify}
					disabled={!!blocked}
					onChange={(on) =>
						switchChoice(
							messagePush,
							on,
							(next) => messages.notify(chat.id, next),
							() => !!messages.chats?.some((other) => other.notify)
						)}
				/>
			{:else}
				{#if chats}<NoneState icon="messages" text={t('none.chats')} />{/if}
			{/each}
		</NotifyTable>
	</Dialog>
{/if}
