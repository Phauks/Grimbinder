<script lang="ts">
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { nameKey } from '#lib/core/sync/room-names.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import type { Holder } from './missing-hands.ts';

	/** On the device that runs the room: who gets the hand of someone who isn't here. */
	interface Props {
		people: readonly LobbyPerson[];
		/** This device's own member id: their hand goes to someone else unless this is picked. */
		me: string | undefined;
		disabled: boolean;
		/** To a member, or face down on the table. */
		ongive: (from: string, to: string | undefined) => void;
	}
	let { people, me, disabled, ongive }: Props = $props();

	const TABLE = 'table';
	let open = $state(false);
	let from = $state.raw<Holder>();
	let picked = $state(TABLE);
	// Whoever was picked may have left since.
	const to = $derived(people.some(({ id }) => id === picked) ? picked : TABLE);

	export function ask(holder: Holder): void {
		from = holder;
		// Someone of the same name is most likely them, back on another device.
		const same = people.find(({ name }) => nameKey(name) === nameKey(holder.name));
		picked = (same ?? people.find(({ id }) => id !== me))?.id ?? TABLE;
		open = true;
	}
</script>

<ConfirmDialog
	bind:open
	title={t('open-table.giveTitle', {
		name: from?.left ? t('open-table.someone') : (from?.name ?? '')
	})}
	{disabled}
	onConfirm={() => from && ongive(from.id, to === TABLE ? undefined : to)}
>
	<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor picked from (2027-01-02): everyone shows at once -->
	<ChoiceGroup
		label={t('open-table.giveHand')}
		hideLabel
		layout="list"
		value={to}
		onChange={(value) => (picked = value)}
		options={[
			...people.map(({ id, name }) => ({ value: id, label: name })),
			{ value: TABLE, label: t('open-table.giveTable') }
		]}
		testid="open-table-give"
	/>
</ConfirmDialog>
