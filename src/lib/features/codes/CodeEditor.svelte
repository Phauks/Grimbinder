<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ADULT_AGE } from '#lib/core/ages.ts';
	import {
		bareCode,
		CARD_LOOKS,
		CARD_SIZES,
		MAX_PROMO_BUTTON,
		MAX_PROMO_CODES,
		MAX_PROMO_HEADING,
		MAX_PROMO_MESSAGE,
		MAX_PROMO_START,
		PROMO_LENGTHS,
		PROMO_WHO,
		PROMO_WORD,
		shownCode,
		type PromoMakeRefusal
	} from '#lib/core/promo/promo.ts';
	import {
		canRepeat,
		MAX_REWARDS,
		REWARD_KINDS,
		shownReward,
		type Reward,
		type RewardKind,
		type RewardResult
	} from '#lib/core/promo/rewards.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		blankMake,
		blankReward,
		blankSettings,
		dayOf,
		endOfDay,
		likeSettings,
		startOfDay,
		whatsWrong,
		type EditorTab
	} from './code-draft.ts';
	import { askCodes, refusalOf } from './codes-api.ts';
	import CountField from './CountField.svelte';
	import GiftCard from './GiftCard.svelte';
	import GiftPanel from './GiftPanel.svelte';
	import { REWARD_ICONS, rewardDetail } from './reward-words.ts';
	import RewardDialog from './RewardDialog.svelte';

	/**
	 * Making a code, or changing one (plan M216; Trevor, 2026-12-27: "Make sure the whole process
	 * can be customized"): what it gives, the code itself, who can use it and when, and the words
	 * people see, beside how their page will look. `/codes/new-code#like=<id>` starts from another
	 * code's settings and `#edit=<id>` changes one.
	 */
	let s = $state(blankSettings(Date.now()));
	/** The code being changed; undefined for a new one. */
	let editing = $state<string>();
	let tab = $state<EditorTab>('gives');
	let busy = $state(false);
	let failed = $state(false);
	let ready = $state(false);
	let previewing = $state(false);
	let rewardDialog = $state<ReturnType<typeof RewardDialog>>();
	const title = $derived(t(editing ? 'codes.edit' : 'codes.new'));

	const access = $derived(adminAccess.current);
	$effect(() => {
		if (access === 'open') untrack(() => void start());
	});
	onMount(() => void groups.load());

	async function start(): Promise<void> {
		const [, how, id] = /^#(like|edit)=([\w-]+)$/.exec(location.hash) ?? [];
		if (!how || ready) {
			ready = true;
			return;
		}
		try {
			const from = (await askCodes({ ask: 'list' })).promos.find((promo) => promo.id === id);
			if (from && how === 'edit') {
				s = structuredClone(from.settings);
				editing = id;
			} else if (from) s = likeSettings(structuredClone(from.settings), Date.now());
			failed = false;
			ready = true;
		} catch {
			failed = true;
		}
	}

	const makeLabel = $derived(
		editing
			? t('codes.save')
			: s.make.kind === 'separate' && s.make.count > 1
				? t('codes.makeMany', { count: s.make.count })
				: t('codes.make')
	);

	const notMade = (why: PromoMakeRefusal): string =>
		({
			taken: t('codes.wrong.taken'),
			group: t('codes.wrong.notYours'),
			game: t('codes.wrong.game'),
			item: t('codes.wrong.item')
		})[why];

	async function make(): Promise<void> {
		const wrong = whatsWrong($state.snapshot(s));
		if (wrong) {
			tab = wrong.tab;
			toast(wrong.words);
			return;
		}
		busy = true;
		try {
			const settings = $state.snapshot(s);
			const answer = await askCodes(
				editing ? { ask: 'change', id: editing, settings } : { ask: 'make', settings }
			);
			toast(t(editing ? 'codes.saved' : 'codes.made'));
			await goto(resolve(`/codes#${editing ?? answer.made}`));
		} catch (e) {
			const why = refusalOf<PromoMakeRefusal>(e);
			if (why) tab = why === 'taken' ? 'code' : 'gives';
			toast(t('codes.makeFailed'), why ? notMade(why) : errorMessage(e));
		} finally {
			busy = false;
		}
	}

	function add(kind: RewardKind): void {
		rewardDialog?.edit(blankReward(kind), (reward) => s.gives.push(reward));
	}
	function edit(i: number): void {
		rewardDialog?.edit(s.gives[i], (reward) => (s.gives[i] = reward));
	}
	const full = $derived(s.gives.length >= MAX_REWARDS);
	const addItems = $derived([
		...REWARD_KINDS.map((kind) => ({
			value: kind,
			label: t(`codes.kind.${kind}`),
			icon: REWARD_ICONS[kind],
			disabled: full || (!canRepeat(kind) && s.gives.some((reward) => reward.kind === kind)),
			onSelect: () => add(kind)
		})),
		{
			value: 'money',
			label: t('codes.kind.money'),
			icon: REWARD_ICONS.pro,
			disabled: true,
			divider: true,
			onSelect: () => {}
		}
	]);

	/** How it will look once used, as if all went well. */
	const sampleResult = (reward: Reward): RewardResult => {
		if (reward.kind === 'pro') return { state: 'waits' };
		if (reward.kind === 'other') return { state: 'collect' };
		return { state: 'done' };
	};
	const shown = $derived(s.gives.map(shownReward));
	/** A code like the ones it will make, for the card. */
	const sample = $derived.by(() => {
		if (s.make.kind === 'shared') {
			const word = s.make.word || 'MOONRISE';
			return { code: word, shown: word };
		}
		const { start, length } = s.make;
		const code = start + 'K7QM2XRD9FHTB4WN'.slice(0, length);
		return { code, shown: shownCode(code, start) };
	});
	const got = $derived(
		s.gives.map((reward, i) => (s.choose && i > 0 ? null : sampleResult(reward)))
	);

	const ownGroups = $derived.by(() => {
		const options = (groups.data ?? [])
			.filter(({ pending }) => !pending)
			.map(({ code, name }) => ({ value: code, label: name }));
		const { group } = s;
		if (group && !options.some(({ value }) => value === group.code))
			options.unshift({ value: group.code, label: group.name });
		return options;
	});
</script>

{#snippet preview()}
	<div class="previews">
		{#if tab !== 'words'}
			<div>
				<h2>{t('codes.tab.card')}</h2>
				<GiftCard card={s.card} code={sample.code} shown={sample.shown} until={s.until} />
			</div>
		{/if}
		<div>
			<h2>{t('codes.page')}</h2>
			<GiftPanel
				heading={s.words.heading}
				message={s.words.message}
				rewards={shown}
				choose={s.choose}
				disabled
			/>
			<p class="button">{s.words.button}</p>
		</div>
		{#if tab === 'words'}
			<div>
				<h2>{t('codes.after')}</h2>
				<GiftPanel
					heading={s.words.doneHeading}
					message={s.words.doneMessage}
					rewards={shown}
					results={got}
				/>
				{#if s.words.link}<p class="button">{s.words.link}</p>{/if}
			</div>
		{/if}
	</div>
{/snippet}

{#snippet panel(shownTab: EditorTab)}
	<div class="panel">
		{#if shownTab === 'gives'}
			<Select
				label={t('codes.theyGet')}
				value={s.choose ? 'one' : 'all'}
				options={[
					{ value: 'all', label: t('codes.all') },
					{ value: 'one', label: t('codes.one') }
				]}
				onChange={(value) => (s.choose = value === 'one')}
			/>
			<ul data-testid="code-gives">
				{#each s.gives as reward, i (i)}
					<ItemRow
						icon={REWARD_ICONS[reward.kind]}
						name={t(`codes.kind.${reward.kind}`)}
						line={rewardDetail(reward)}
						onclick={() => edit(i)}
					>
						{#snippet end()}
							<IconButton
								icon="close"
								label={t('codes.remove', { name: t(`codes.kind.${reward.kind}`) })}
								onclick={() => s.gives.splice(i, 1)}
							/>
						{/snippet}
					</ItemRow>
				{/each}
			</ul>
			<Menu label={t('codes.add')} items={addItems}>
				{#snippet trigger()}<span class="add"><Icon name="add" /> {t('codes.add')}</span>{/snippet}
			</Menu>
		{:else if shownTab === 'code'}
			<TextField label={t('codes.nameHidden')} bind:value={s.name} maxlength={60} />
			<!-- They may be printed already, so what makes the codes stays as it was. -->
			<Select
				label={t('codes.kind')}
				value={s.make.kind}
				options={[
					{ value: 'separate', label: t('codes.separate') },
					{ value: 'shared', label: t('codes.shared') }
				]}
				disabled={!!editing}
				onChange={(kind) => {
					if (kind !== s.make.kind) s.make = blankMake[kind]();
				}}
			/>
			{#if s.make.kind === 'separate'}
				{@const make = s.make}
				<div class="pair">
					<TextField
						label={t('codes.startsWith')}
						bind:value={make.start}
						filter={(text) => bareCode(text).replace(/[^A-Z0-9]/g, '')}
						maxlength={MAX_PROMO_START}
						disabled={!!editing}
						plain
					/>
					<Select
						label={t('codes.random')}
						value={String(make.length)}
						options={PROMO_LENGTHS.map((count) => ({
							value: String(count),
							label: t('codes.characters', { count })
						}))}
						disabled={!!editing}
						onChange={(value) =>
							(make.length = PROMO_LENGTHS.find((each) => String(each) === value) ?? 12)}
					/>
				</div>
				<div class="pair">
					<CountField
						label={t('codes.howMany')}
						value={make.count}
						max={MAX_PROMO_CODES}
						disabled={!!editing}
						onChange={(count) => (make.count = count ?? 0)}
						needed
					/>
					<CountField
						label={t('codes.usesEach')}
						value={s.uses}
						onChange={(uses) => (s.uses = uses)}
					/>
				</div>
			{:else}
				<TextField
					label={t('codes.code')}
					bind:value={s.make.word}
					filter={(text) => bareCode(text).replace(/[^A-Z0-9]/g, '')}
					maxlength={PROMO_WORD.max}
					disabled={!!editing}
					plain
				/>
			{/if}
		{:else if shownTab === 'limits'}
			<Select
				label={t('codes.whoCan')}
				value={s.who}
				onChange={(who) => (s.who = who)}
				options={PROMO_WHO.map((value) => ({ value, label: t(`codes.who.${value}`) }))}
			/>
			<Select
				label={t('codes.group')}
				value={s.group?.code}
				options={ownGroups}
				placeholder={t('codes.pickGroup')}
				disabled={s.who !== 'group'}
				onChange={(code) => {
					const label = ownGroups.find(({ value }) => value === code)?.label ?? '';
					s.group = { code, name: label };
				}}
			/>
			<div class="pair">
				<DateField
					label={t('codes.from')}
					value={dayOf(s.from)}
					onChange={(day) => day && (s.from = startOfDay(day))}
				/>
				<DateField
					label={t('codes.lastDay')}
					value={s.until === null ? '' : dayOf(s.until)}
					min={dayOf(s.from)}
					onChange={(day) => (s.until = day ? endOfDay(day) : null)}
				/>
			</div>
			<div class="pair">
				<CountField
					label={t('codes.people')}
					value={s.people}
					onChange={(people) => (s.people = people)}
				/>
				<NumberSelect
					label={t('codes.perPerson')}
					value={s.perPerson}
					min={1}
					max={100}
					onchange={(n) => (s.perPerson = n)}
				/>
			</div>
			<Toggle
				label={t('codes.adultOnly', { age: ADULT_AGE })}
				checked={s.adult}
				onChange={(on) => (s.adult = on)}
			/>
			<Toggle label={t('codes.tell')} checked={s.tell} onChange={(on) => (s.tell = on)} />
		{:else if shownTab === 'card'}
			<TextField
				label={t('codes.heading')}
				bind:value={s.card.heading}
				maxlength={MAX_PROMO_HEADING}
			/>
			<TextField
				label={t('codes.card.line')}
				bind:value={s.card.line}
				maxlength={MAX_PROMO_HEADING}
			/>
			<Select
				label={t('codes.card.look')}
				value={s.card.look}
				options={CARD_LOOKS.map((value) => ({ value, label: t(`codes.card.look.${value}`) }))}
				onChange={(look) => (s.card.look = look)}
			/>
			<Select
				label={t('codes.card.size')}
				value={s.card.size}
				options={CARD_SIZES.map((value) => ({ value, label: t(`codes.card.size.${value}`) }))}
				onChange={(size) => (s.card.size = size)}
			/>
			<Toggle
				label={t('codes.card.logo')}
				checked={s.card.logo}
				onChange={(on) => (s.card.logo = on)}
			/>
			<Toggle label={t('codes.card.qr')} checked={s.card.qr} onChange={(on) => (s.card.qr = on)} />
		{:else}
			<h2>{t('codes.before')}</h2>
			<TextField
				label={t('codes.heading')}
				bind:value={s.words.heading}
				maxlength={MAX_PROMO_HEADING}
			/>
			<TextField
				label={t('codes.message')}
				bind:value={s.words.message}
				maxlength={MAX_PROMO_MESSAGE}
			/>
			<TextField
				label={t('codes.button')}
				bind:value={s.words.button}
				maxlength={MAX_PROMO_BUTTON}
			/>
			<h2>{t('codes.after')}</h2>
			<TextField
				label={t('codes.heading')}
				bind:value={s.words.doneHeading}
				maxlength={MAX_PROMO_HEADING}
			/>
			<TextField
				label={t('codes.message')}
				bind:value={s.words.doneMessage}
				maxlength={MAX_PROMO_MESSAGE}
			/>
			<div class="pair">
				<TextField label={t('codes.link')} bind:value={s.words.link} maxlength={MAX_PROMO_BUTTON} />
				<TextField
					label={t('codes.goesTo')}
					bind:value={s.words.path}
					placeholder="/groups"
					disabled={!s.words.link.trim()}
					maxlength={200}
					plain
				/>
			</div>
		{/if}
	</div>
{/snippet}

<Page {title}>
	{#snippet subtitle()}
		<Crumbs crumbs={[{ label: t('codes.title'), href: resolve('/codes') }]} />
	{/snippet}
	{#snippet actions()}
		<span class="see">
			<IconButton icon="show" label={t('codes.preview')} onclick={() => (previewing = true)} />
		</span>
	{/snippet}
	<AdminGate text={t('codes.adminsOnly')} {failed} onRetry={() => void start()}>
		<div class="editor" inert={!ready} aria-busy={!ready}>
			<div class="form">
				<Tabs
					bind:value={tab}
					label={title}
					dense
					tabs={(['gives', 'code', 'limits', 'card', 'words'] as const).map((value) => ({
						value,
						label: t(`codes.tab.${value}`)
					}))}
					{panel}
				/>
				<div class="foot">
					<Button variant="quiet" href={resolve('/codes')}>{t('common.cancel')}</Button>
					<Button variant="accent" icon="gift" disabled={busy} onclick={make}>{makeLabel}</Button>
				</div>
			</div>
			<aside aria-label={t('codes.preview')}>{@render preview()}</aside>
		</div>
	</AdminGate>
</Page>

<RewardDialog bind:this={rewardDialog} />
<Dialog bind:open={previewing} title={t('codes.preview')}>{@render preview()}</Dialog>

<style>
	.editor {
		display: grid;
		gap: var(--space-6);
		align-items: start;
	}
	aside {
		display: none;
	}
	.panel,
	.previews {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}
	.panel {
		padding-top: var(--space-4);
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		align-items: end;
	}
	h2 {
		margin: 0 0 var(--space-2);
		color: var(--heading);
		font-size: 1rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.add {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		padding: 0 var(--space-3);
		color: var(--heading);
		white-space: nowrap;
	}
	.button {
		margin: var(--space-2) 0 0;
		padding: var(--space-3);
		border: 1px solid var(--heading);
		border-radius: var(--card-radius);
		color: var(--heading);
		font-weight: 600;
		text-align: center;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		justify-content: end;
		padding-top: var(--space-5);
	}
	@media (min-width: 60rem) {
		.editor {
			grid-template-columns: minmax(0, 1fr) 23rem;
		}
		aside {
			display: block;
		}
		.see {
			display: none;
		}
	}
</style>
