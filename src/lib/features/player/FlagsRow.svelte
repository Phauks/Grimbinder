<script lang="ts">
	import {
		FLAG_IDS,
		FLAG_PLACES,
		MAX_FLAGS,
		parseFlagChoice,
		sameFlags,
		type FlagId,
		type FlagPlace
	} from '#lib/core/profile/flags.ts';
	import { seatFrame } from '#lib/core/frames/index.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Flag from '#lib/ui/flags/Flag.svelte';
	import { flagName } from '#lib/ui/flags/flag-label.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { avatarPicture } from './avatar-picture.svelte.ts';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The player's flags in their Profile (Trevor, 2026-12-23): one row, and a dialog that picks
	 * them, where they show ("Each person picks A or B": beside the name or a ring round the
	 * picture) and who sees them past a game. A flag can say something personal, so none is
	 * suggested, the dialog says who sees it first, and nothing is kept until they press the
	 * button that says so. The same words for every flag.
	 */
	let open = $state(false);
	let ids = $state.raw<readonly FlagId[]>([]);
	let place = $state<FlagPlace>('name');
	let friends = $state(false);
	let everyone = $state(false);

	const saved = $derived(playerSettings.current.flags);
	const name = $derived(joinedRoom.player?.view?.me.name ?? savedPlayerName());
	const signedIn = $derived(account.status === 'signed-in');
	const changed = $derived(
		!sameFlags(ids.length ? { ids: [...ids], place } : undefined, saved) ||
			(ids.length > 0 && (friends !== saved?.friends || everyone !== saved.everyone))
	);

	function begin() {
		ids = saved?.ids ?? [];
		place = saved?.place ?? 'name';
		friends = saved?.friends ?? false;
		everyone = saved?.everyone ?? false;
		open = true;
	}

	/** Takes a flag off, or adds it in place of the oldest when there is no room for one more. */
	function pick(id: FlagId) {
		ids = ids.includes(id)
			? ids.filter((other) => other !== id)
			: [...ids, id].slice(-MAX_FLAGS[place]);
	}

	async function showEveryone(on: boolean) {
		// Everyone includes friends. Without a yes to 18 or over the switch goes back off.
		if (on && !(await ensureAdult('profile-flags'))) return;
		everyone = on;
		if (on) friends = true;
	}

	function save() {
		playerSettings.update({
			flags: parseFlagChoice({ ids, place, friends, everyone, agreed: new Date().toISOString() })
		});
		// A room this phone is in hears it now, whatever screen this is on.
		void joinedRoom.player?.sendLook();
		open = false;
	}
</script>

<SettingRow label={t('player.flags')}>
	{#snippet control(labelId)}
		<span class="value">
			<span class="marks" data-testid="flags-marks"
				>{#each saved?.ids ?? [] as id (id)}<Flag {id} />{:else}<NoneState inline />{/each}</span
			>
			<IconButton
				icon="edit"
				label={t('player.flags.edit')}
				aria-haspopup="dialog"
				aria-describedby={labelId}
				onclick={begin}
			/>
		</span>
	{/snippet}
</SettingRow>

<Dialog bind:open title={t('player.flags')}>
	<div class="body" data-testid="flags-dialog">
		<p>{t('player.flags.who')}</p>
		<div class="where">
			<!-- Their own seat, as the table will see it. -->
			<span class="seat" aria-hidden="true"
				><SeatDisc
					size={104}
					{name}
					number={1}
					avatar={playerSettings.current.avatar}
					picture={avatarPicture.url}
					frame={seatFrame(playerSettings.current.frame)}
					flags={{ ids: [...ids], place }}
					growIn={false}
				/></span
			>
			<div class="choice">
				<ChoiceGroup
					label={t('player.flags.place')}
					hideLabel
					layout="joined"
					value={place}
					options={FLAG_PLACES.map((value) => ({ value, label: t(`player.flags.place.${value}`) }))}
					onChange={(next) => {
						place = next;
						ids = ids.slice(0, MAX_FLAGS[next]);
					}}
				/>
				<p>{t(`player.flags.most.${place}`)}</p>
			</div>
		</div>
		<div class="tiles">
			{#each FLAG_IDS as id (id)}
				<button type="button" aria-pressed={ids.includes(id)} onclick={() => pick(id)}
					><Flag {id} named /><span>{flagName(id)}</span></button
				>
			{/each}
		</div>
		<div>
			<SettingToggle
				label={t('player.flags.friends')}
				checked={friends}
				disabled={!signedIn || everyone}
				onChange={(on) => (friends = on)}
			/>
			<!-- Its page has to be open to everyone first ("Show my profile to everyone"). -->
			<SettingToggle
				label={t('player.flags.everyone')}
				checked={everyone}
				disabled={!signedIn || !playerSettings.current.publicProfile}
				onChange={(on) => void showEveryone(on)}
			/>
		</div>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={!changed}
			confirmLabel={ids.length || !saved
				? t('player.flags.show', { count: Math.max(1, ids.length) })
				: t('player.flags.showNone')}
		/>
	{/snippet}
</Dialog>

<style>
	.value {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
	}
	.marks {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		--flag-size: 1.1em;
	}
	.body {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.where {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
	}
	/* Room for a laurel, drawn past the token's edge, and the name under it. */
	.seat {
		padding: var(--space-3);
	}
	.choice {
		display: grid;
		gap: var(--space-2);
		width: 100%;
		min-width: 0;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.2rem, 1fr));
		gap: var(--space-2);
	}
	.tiles button {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: var(--space-1);
		min-height: 3.6rem;
		padding: var(--space-2) var(--space-1);
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: inherit;
		font: inherit;
		font-size: 0.82rem;
		line-height: 1.15;
		cursor: pointer;
		--flag-size: 1.45rem;
	}
	.tiles button[aria-pressed='true'] {
		border-color: var(--choice-selected-border);
		background: var(--choice-selected-background);
		box-shadow: inset 0 0 0 1px var(--choice-selected-border);
	}
</style>
