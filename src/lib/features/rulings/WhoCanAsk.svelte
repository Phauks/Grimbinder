<script lang="ts">
	import { onMount } from 'svelte';
	import { AGES } from '#lib/core/ages.ts';
	import { rulingPush } from '#lib/features/friends/invite-push.svelte.ts';
	import { pushBlockedNote } from '#lib/features/push/blocked-note.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { knownGameOptions } from './known-games.ts';
	import { MAX_KNOWN_GAMES } from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { rulings } from './rulings.svelte.ts';

	/**
	 * Saying yes to questions (Trevor, 2026-12-23: "just make sure people sign off"): from friends,
	 * from each group on its own and from the general public (Trevor, 2026-12-25, option A: a switch
	 * under the others), all off until turned on, and whether this device is notified. First come the
	 * games you know (Trevor, 2026-12-25, option A: one drop-down), as no other brings a question.
	 */
	/** A switch moves at once and stays enabled while it saves; a failed save puts it back. */
	let moved = $state.raw<Record<string, boolean>>({});
	const agreed = $derived(
		!!rulings.data?.friends ||
			!!rulings.data?.public ||
			!!rulings.data?.groups.some((group) => group.on)
	);

	/** As ticked, until it is saved: one save at a time, so the last tick is the one kept. */
	let ticked = $state.raw<string[]>();
	const games = $derived(ticked ?? rulings.data?.games ?? []);
	const options = $derived(knownGameOptions(games, workshopList.games));
	let saving = false;

	onMount(() => {
		void rulingPush.refresh();
		void workshopList.load();
	});

	async function know(next: string[]): Promise<void> {
		ticked = next.slice(0, MAX_KNOWN_GAMES);
		if (saving) return;
		saving = true;
		try {
			for (let sent; ticked && ticked !== sent;) await rulings.know((sent = ticked));
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			ticked = undefined;
			saving = false;
		}
	}

	async function change(from: string, on: boolean, save: () => Promise<void>): Promise<void> {
		moved = { ...moved, [from]: on };
		try {
			await save();
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			moved = Object.fromEntries(Object.entries(moved).filter(([key]) => key !== from));
		}
	}
	const agree = (from: string, on: boolean) => change(from, on, () => rulings.agree(from, on));
	/** From people you don't know, so only for those who say they are old enough. */
	const agreePublic = (on: boolean) =>
		change('public', on, async () => {
			if (!on || (await ensureAdult('public-rulings'))) await rulings.agree('public', on);
		});
	const notify = (on: boolean) =>
		change('notify', on, async () => {
			if (!on) await rulingPush.turnOff();
			else if (!(await rulingPush.turnOn()) && !rulingPush.blocked)
				toast(t('rulings.who.notifyFailed'));
		});
</script>

<div class="who" data-testid="who-can-ask">
	<p>{t('rulings.who.text')}</p>
	<Select
		label={t('rulings.who.games')}
		multiple
		values={games}
		{options}
		placeholder={t('rulings.who.chooseGames')}
		onValuesChange={(next) => void know(next)}
	/>
	<Toggle
		label={t('rulings.who.friends')}
		checked={moved.friends ?? !!rulings.data?.friends}
		onChange={(on) => void agree('friends', on)}
	/>
	{#each rulings.data?.groups ?? [] as group (group.chat)}
		<Toggle
			label={group.name}
			checked={moved[group.chat] ?? group.on}
			onChange={(on) => void agree(group.chat, on)}
		/>
	{/each}
	<Toggle
		label={t('rulings.public')}
		description={t('rulings.who.public', { age: AGES['public-rulings'] })}
		checked={moved.public ?? !!rulings.data?.public}
		onChange={(on) => void agreePublic(on)}
	/>
	<div class="notify">
		<Toggle
			label={t('rulings.who.notify')}
			checked={moved.notify ?? rulingPush.on}
			disabled={!!rulingPush.blocked || (!agreed && !rulingPush.on)}
			note={pushBlockedNote(rulingPush.blocked)}
			onChange={(on) => void notify(on)}
		/>
	</div>
</div>

<style>
	.who {
		display: grid;
		gap: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		line-height: calc(1.4 * var(--line-spacing));
	}
	.notify {
		padding-block-start: var(--space-2);
		border-top: var(--border-width) solid var(--border);
	}
</style>
