<script lang="ts">
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
	import { isRuleType, joinsGame, outsideTheBag, typeOrder } from '#lib/core/data/ruleset/ports.ts';
	import { typeLabel, typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import { allowedOffScriptIn } from '#lib/features/modes/game-mode.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		fromScript,
		type Character,
		type CharacterId,
		type CharacterType
	} from '#lib/core/data/index.ts';
	import { BLUFFS_PER_SET, surplusSeats, type Command } from '#lib/core/engine/index.ts';
	import {
		analyseSelection,
		planBag,
		selectedIds,
		travellerRange,
		listMoreTravellers,
		moreTravellers,
		isRuleCharacter,
		validRandomSelection
	} from '#lib/core/rules/setup/bag-plan.ts';
	import { canDuplicate } from '#lib/core/rules/setup/bag-characters.ts';
	import { jinxSetupWarnings } from '#lib/core/rules/jinxes/jinxes.ts';
	import { scriptFacts } from '#lib/core/rules/setup/script-facts.ts';
	import { scriptMaxPlayers, teensyvilleWarnings } from '#lib/core/rules/setup/teensyville.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import GlossaryText from '#lib/features/glossary/GlossaryText.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CharacterChoice from './CharacterChoice.svelte';
	import SelectionList from './SelectionList.svelte';
	import type { SetupGamePort } from './game-port.ts';
	import SetupCandles from './SetupCandles.svelte';
	import SetupCheckPanel from './SetupCheckPanel.svelte';
	import { checkedCharacters } from './checked-characters.svelte.ts';
	import OwnCharacterCheck from './OwnCharacterCheck.svelte';
	import { checkKey, ownCharacters } from '#lib/core/rules/setup/custom-check.ts';
	import StandInDialog from './StandInDialog.svelte';
	import AddCharactersDialog from './AddCharactersDialog.svelte';
	import BluffsStep from './BluffsStep.svelte';
	import { BluffSets } from './bluff-sets.svelte.ts';
	import SetupSteps from './SetupSteps.svelte';
	import { BagSteps } from './bag-steps.svelte.ts';
	import { backToNewGame, notBegun, startedInRoom } from '#lib/features/modes/new-game-draft.ts';
	import GameAndScript from './GameAndScript.svelte';
	import { dealStep } from '#lib/features/modes/deal-title.ts';
	import SetupOffScript from './SetupOffScript.svelte';
	import GameOptions from './GameOptions.svelte';
	import { DEMON_SET, bluffsInGame } from '#lib/features/bluffs/bluffs.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PlayerCountSheet from './PlayerCountSheet.svelte';
	import SetupBar from './SetupBar.svelte';
	import SetupDealt from './SetupDealt.svelte';
	import BagSettings from './BagSettings.svelte';
	import JoinButton from './JoinButton.svelte';
	import { arrangeSeats } from './arrange-seats.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import { buildErrors, setupWarningMessages } from './build-check.ts';
	import { setupSelection } from './selection.svelte.ts';
	import { duplicatesAllowedIn, gameModeOf } from '#lib/features/modes/game-mode.ts';
	import { requiredInBag } from './required.ts';
	import { afterTownBag, townsAround } from '#lib/features/modes/town-setup.ts';

	interface Props {
		port: SetupGamePort;
	}

	let { port }: Props = $props();

	let clearOpen = $state(false);
	let replaceOpen = $state(false);
	let errorsOpen = $state(false);
	let query = $state('');
	onMount(() => void loadOfficialData());

	const game = $derived(port.game);
	const ruleset = $derived(rulesetOf(game?.script));
	/** Until the game begins, this step's Back goes to the start flow's step before. */
	const unbegun = $derived(!!game && notBegun(game));
	/** The towns set up before and after this one, in a game of several. */
	const towns = $derived(game && unbegun ? townsAround(game.gameId) : undefined);
	const data = $derived(officialData.current);
	// The game's own script, so a homebrew character is found even if the Scripts page moved on.
	const script = $derived(game && data ? fromScript(game.script, data).script : undefined);
	$effect(() => {
		if (game) setupSelection.open(game.gameId, game.seating.length);
	});
	const s = $derived(setupSelection.state);

	const lookup = (id: CharacterId): Character | undefined => port.lookup?.get(id);
	const findByName = (name: string) =>
		[...(port.lookup?.values() ?? [])].find((c) => c.name.toLowerCase() === name.toLowerCase())?.id;

	// Fabled and Loric are rule characters: the grimoire adds them, the bag never holds them.
	const choices = $derived(
		script?.characters.filter((c) => !isRuleCharacter(c.type, ruleset)) ?? []
	);
	const scriptOrder = $derived(choices.map((c) => c.id));
	/**
	 * Travellers listed first (Trevor, 2026-10-18): the script's own, then, on an official
	 * edition, that edition's, which aren't on its sheet but go with it.
	 */
	const editionTravellers = $derived(
		script?.edition && data
			? data.characters.filter(
					(c) =>
						joinsGame(ruleset, c.type) &&
						c.edition === script.edition &&
						!scriptOrder.includes(c.id)
				)
			: []
	);
	// Travellers past the game's table, with every other Traveller listed when too few (core).
	const travellersNeeded = $derived(travellerRange(s.players, 0, rulesetOf(game?.script)).min);
	const otherTravellers = $derived(
		data ? moreTravellers([...choices, ...editionTravellers], data.characters) : []
	);
	const otherTravellersListed = $derived(
		listMoreTravellers([...choices, ...editionTravellers], travellersNeeded) ? otherTravellers : []
	);
	/**
	 * The script's own Fabled and Loric, then any other the game has in play (Trevor,
	 * 2026-10-18). They go straight into the game's rule characters, never the bag. One not on
	 * the script leaves the list once taken out, back to its Add dialog (Trevor, 2026-10-31).
	 */
	const scriptRules = $derived(
		script?.characters.filter((c) => isRuleCharacter(c.type, ruleset)) ?? []
	);
	const inRule = $derived(new Set(game ? ruleCharacterIds(game) : []));
	const offScriptRules = $derived.by(() => {
		const onScript = new Set(scriptRules.map((c) => c.id));
		return (game ? ruleCharacterIds(game) : [])
			.filter((id) => !onScript.has(id))
			.map((id) => lookup(id))
			.filter((c): c is Character => c !== undefined);
	});
	/** Every character of a type there is, the script's (and edition's) first, for its Add dialog. */
	function allOf(type: CharacterType): Character[] {
		const recommended = [...(script?.characters ?? []), ...editionTravellers].filter(
			(c) => c.type === type
		);
		const seen = new Set(recommended.map((c) => c.id));
		return [
			...recommended,
			...(data?.characters ?? []).filter((c) => c.type === type && !seen.has(c.id))
		];
	}
	/** Which type's Add dialog is open: one the bag never deals (Travellers, Fabled, Loric). */
	let adding = $state<CharacterType | undefined>(undefined);
	const outside = $derived(typeOrder(ruleset).filter((type) => outsideTheBag(ruleset, type)));
	/**
	 * Travellers are rarely in play, so their section starts closed (Trevor, 2026-10-18),
	 * unless one was already chosen when the screen opened (a resumed setup).
	 */
	let travellersChosenAtStart = $state<boolean | undefined>(undefined);
	/**
	 * Characters chosen though they are not on the script (Infinite Possibilities' hidden
	 * extras, or any other addition), listed under their own type with an off-script mark
	 * (Trevor, 2026-10-18). A rule's hidden ones stay listed while the rule allows them; any
	 * other leaves the list once taken out, back to its Add dialog (Trevor, 2026-10-31).
	 */
	let offScriptSeen = $state.raw<CharacterId[]>([]);
	$effect(() => {
		const onScript = new Set([...scriptOrder, ...editionTravellers.map((c) => c.id)]);
		const kept = offScriptSeen.filter((id) => ruleAllowed.has(id) || (s.selection[id] ?? 0) > 0);
		const added = Object.keys(s.selection).filter(
			(id) => (s.selection[id] ?? 0) > 0 && !onScript.has(id) && !kept.includes(id)
		);
		if (added.length || kept.length < offScriptSeen.length) offScriptSeen = [...kept, ...added];
	});
	const offScript = $derived(
		offScriptSeen
			.map((id) => lookup(id))
			.filter((c): c is Character => c !== undefined && !isRuleCharacter(c.type, ruleset))
	);
	/**
	 * Only the chosen characters, with the search still applying (Trevor, 2026-10-18). The
	 * Demon's bluffs stay in their own section below, not here (Trevor, 2026-10-29).
	 */
	let selectedOnly = $state(false);
	const listed = $derived(
		[
			...choices,
			...editionTravellers,
			...otherTravellersListed,
			...offScript.filter((c) => !otherTravellersListed.includes(c)),
			...scriptRules,
			...offScriptRules
		].filter(
			(c, i, all) =>
				all.findIndex((o) => o.id === c.id) === i &&
				(!selectedOnly || (s.selection[c.id] ?? 0) > 0 || inRule.has(c.id))
		)
	);
	/** Characters a rule put in play (+1, Infinite Possibilities) aren't marked; re-read as picked. */
	const ruleAllowed = $derived.by(() => {
		void Object.values(s.selection);
		return game ? allowedOffScriptIn(game) : new Set<CharacterId>();
	});
	const offScriptIds = $derived(
		new Set(
			[...otherTravellersListed, ...offScript, ...offScriptRules]
				.map((c) => c.id)
				.filter((id) => !ruleAllowed.has(id))
		)
	);
	/** The Demon's bluffs, chosen below the list, are tagged in it (Trevor, 2026-10-18). */
	const bluffIds = $derived(new Set(game?.bluffs[DEMON_SET] ?? []));
	const listedIds = $derived(
		new Set([...scriptOrder, ...[...editionTravellers, ...scriptRules].map((c) => c.id)])
	);
	/** The game's character types first, in its order (the script sheet's). */
	const TYPES = $derived(typeOrder(ruleset));

	const ready = $derived(script !== undefined && game !== undefined && s.gameId === game.gameId);
	let extrasIncomplete = $state(false);
	/** A mode that deals no bag (Sushi Buffet, Whale Buffet): its draft's name. */
	const dealt = $derived(game ? dealStep(game.gameId) : undefined);
	/**
	 * Travellers a special rule lets into the bag (Stowed Away: up to 2, the other counts for
	 * that many fewer players). Otherwise a selected Traveller is one more player.
	 */
	const travellersInBag = $derived(game ? (gameModeOf(game)?.setup.travellers?.inBag ?? 0) : 0);
	/** Characters may have several copies (Duplicate Characters, Trevor 2026-10-24). */
	const duplicatesAllowed = $derived(game ? duplicatesAllowedIn(game) : undefined);
	const analysis = $derived(
		analyseSelection({
			script,
			players: s.players,
			selection: s.selection,
			ruleCharacters: game ? ruleCharacterIds(game) : undefined,
			scriptOrder,
			homebrewJinxes: script?.homebrewJinxes,
			lookup,
			findByName,
			travellersInBag,
			duplicatesAllowed
		})
	);
	const plan = $derived(
		planBag({
			selection: s.selection,
			scriptCharacters: choices,
			lookup,
			standIns: s.standIns,
			ruleset
		})
	);
	// The Lunatic's Demon token, changed from the setup check.
	let askingFor = $state<CharacterId | undefined>(undefined);
	let standInOpen = $state(false);
	const askingStandIn = $derived(plan.standIns.find((x) => x.characterId === askingFor));
	const ids = $derived(selectedIds(s.selection, scriptOrder));
	const name = (id: CharacterId) => lookup(id)?.name ?? id;
	// Jinxes from the characters chosen for play; "requires" from the whole
	// script, to know whether the required character could be put in play at all.
	const facts = $derived(
		data && script
			? scriptFacts(
					ids.map((id) => lookup(id)).filter((c): c is Character => c !== undefined),
					data.jinxes,
					script.homebrewJinxes
				)
			: undefined
	);
	const requirements = $derived(
		data && script
			? scriptFacts(script.characters, data.jinxes, script.homebrewJinxes).requirements
			: []
	);
	const jinxes = $derived(facts?.jinxes ?? []);
	// Each selected character's selected jinx partners, shown by their icons (Trevor, 2026-10-19).
	const jinxPartners = $derived.by(() => {
		const of: Record<string, Character[]> = {};
		for (const [a, b] of jinxes.map((j) => j.characters)) {
			const ca = lookup(a);
			const cb = lookup(b);
			if (ca && cb) {
				(of[a] ??= []).push(cb);
				(of[b] ??= []).push(ca);
			}
		}
		return of;
	});
	const travellers = $derived(ids.filter((id) => joinsGame(ruleset, lookup(id)?.type)).length);
	const travellerLimits = $derived(
		travellersInBag ? travellerRange(s.players, travellersInBag) : undefined
	);
	const warnings = $derived([
		...setupWarningMessages(analysis.warnings, requirements, name),
		...plan.issues.map((i) => i.message),
		...jinxSetupWarnings(jinxes, ids, name).map((w) => w.message),
		...(script ? teensyvilleWarnings(script.characters, s.players) : []),
		// A Demon bluff that is also chosen: a warning, never a lock (Trevor, 2026-10-23).
		...[...bluffIds]
			.filter((id) => (s.selection[id] ?? 0) > 0)
			.map((id) => t('setup.check.bluffInPlay', { name: name(id) }))
	]);

	const errors = $derived(
		buildErrors({
			analysis,
			issues: plan.issues,
			travellers,
			travellerMax: travellersInBag ? travellerLimits?.max : undefined
		})
	);

	// Copies only where a character's rules allow them (Village Idiot, Legion, or with the
	// Pope or Atheist in play), never through a general switch (Trevor, 2026-10-15).
	const inPlay = $derived(
		[...ids, ...(game ? ruleCharacterIds(game) : [])]
			.map((id) => lookup(id))
			.filter((c): c is Character => c !== undefined)
	);
	/** The Bluffs step's sets, and the steps of this screen (Trevor, 2026-12-22). */
	const bluffs = new BluffSets(() => ({
		game,
		characters: port.lookup,
		chosen: ids,
		inPlay,
		players: s.players,
		script: choices,
		send,
		onFull: () => toast(t('setup.bluffsFull', { count: BLUFFS_PER_SET }))
	}));
	const steps = new BagSteps(() => ({
		gameId: game?.gameId,
		ready,
		players: s.players,
		chosen: Object.values(analysis.chosen).reduce((n, count) => n + count, 0),
		tokens: analysis.tokens,
		bluffs: game && port.lookup && bluffsInGame(game, port.lookup) ? bluffs : undefined,
		sameBag,
		blocked: extrasIncomplete,
		noBag: dealt !== undefined
	}));
	/** The step before the first one: the town before, or where the game was chosen. */
	const startedFrom = $derived.by(() => {
		if (!game || !unbegun) return undefined;
		if (towns?.before) {
			const { label, href } = towns.before;
			return { label, open: () => void goto(href, { replaceState: true }) };
		}
		const { gameId } = game;
		return {
			label: startedInRoom(gameId) ? t('room.lobby.title') : t('setup.newGame'),
			open: () => void leave(gameId)
		};
	});
	async function leave(gameId: string) {
		await port.flush();
		await backToNewGame(gameId, s.players);
	}
	/** The script's own characters in play, each with the Storyteller's check (M85). */
	const own = $derived(
		ownCharacters(inPlay).map((character) => ({
			character,
			checked: checkedCharacters.has(checkKey(character))
		}))
	);
	let checkingId = $state<CharacterId>();
	let checkOpen = $state(false);

	$effect(() => {
		if (ready && travellersChosenAtStart === undefined)
			travellersChosenAtStart =
				travellersInBag > 0 || ids.some((id) => joinsGame(ruleset, lookup(id)?.type));
	});

	// A character the mode or a special rule requires stays chosen, locked, and tapping it
	// says why (Trevor, 2026-10-22): put back if it was taken out before this, or by Clear.
	const required = $derived(game ? requiredInBag(game) : new Map<CharacterId, string>());
	$effect(() => {
		for (const id of required.keys())
			if ((s.selection[id] ?? 0) === 0) setupSelection.setCopies(id, 1);
	});
	/** What Clear takes out: everything but the locked and the required. */
	const clearable = $derived(
		ids.filter((id) => !s.locked.includes(id) && !required.has(id)).length
	);
	function explainRequired(character: Character) {
		toast(t('setup.required'), t('setup.requiredBy', { rule: required.get(character.id) ?? '' }));
	}

	function toggle(character: Character) {
		if (!isRuleCharacter(character.type, ruleset))
			return setupSelection.tap(character.id, () => held(character));
		send({
			type: inRule.has(character.id) ? 'RemoveRuleCharacter' : 'AddRuleCharacter',
			characterId: character.id
		});
	}
	/** A required or locked one stays in, saying why (a lock holds against taps, 2026-10-22). */
	function held(character: Character): boolean {
		if (required.has(character.id)) explainRequired(character);
		else if (s.locked.includes(character.id)) toast(t('setup.locked'), t('setup.lockedHelp'));
		return required.has(character.id) || s.locked.includes(character.id);
	}

	/** True once any tile of the current bag was drawn: rebuilding would put them back. */
	const bagTiles = $derived(Object.values(game?.bag?.tiles ?? {}));
	const drawnCount = $derived(bagTiles.filter((t) => t.drawnBySeat !== undefined).length);
	const drawStarted = $derived(drawnCount > 0);

	function send(command: Command): boolean {
		const result = port.dispatch(command);
		if (!result.ok) toast(t('setup.couldNot'), result.error.message);
		return result.ok;
	}

	/**
	 * Build bag: errors are confirmed first (never by accident, but the Storyteller can
	 * still build anyway), then replacing a bag that is being drawn from.
	 */
	/**
	 * The bag in the game holds what is chosen now: Build bag goes back to its draw rather
	 * than starting a new one (Trevor, 2026-10-17).
	 */
	const sameBag = $derived.by(() => {
		const key = (ids: string[]) => [...ids].sort().join('|');
		return (
			bagTiles.length > 0 &&
			key(bagTiles.map((t) => t.grimoire)) === key(plan.tiles.map((t) => t.grimoire)) &&
			key((game?.bag?.unseated ?? []).map((r) => r.label)) ===
				key(plan.unseated.map((r) => r.label))
		);
	});

	function requestBuild(confirmedErrors = false) {
		errorsOpen = false;
		if (sameBag && game) void openDraw(game.gameId);
		else if (!confirmedErrors && errors.length > 0) errorsOpen = true;
		else if (drawStarted) replaceOpen = true;
		else void buildBag();
	}

	/** Seats the player count, adding seats or taking away empty ones; false if refused. */
	function seatPlayers(): boolean {
		// A seat for each player, selected Travellers included.
		for (let n = port.game?.seating.length ?? 0; n < analysis.players; n++) {
			if (!send({ type: 'AddSeat' })) return false;
		}
		for (const seatId of port.game ? surplusSeats(port.game, analysis.players) : []) {
			if (!send({ type: 'RemoveSeat', seatId })) return false;
		}
		return true;
	}

	/**
	 * The game's seats follow the player count as soon as it changes (Trevor, 2026-11-16: "we
	 * shouldn't have to go to arrange in order to update the grim to allow there to be more
	 * seats"), so the board, Seating and every phone in the room see them at once.
	 */
	$effect(() => {
		void analysis.players;
		if (ready) untrack(seatPlayers);
	});

	/** Seats the player count, builds the bag and opens the draw. */
	async function buildBag() {
		replaceOpen = false;
		if (!game || !seatPlayers()) return;
		const built = send({
			type: 'BuildBag',
			tiles: plan.tiles,
			includeTravellers: plan.includeTravellers,
			unseated: plan.unseated
		});
		if (!built) return;
		await port.flush();
		await openDraw(game.gameId);
	}

	/**
	 * Seated for this screen's count, the board without a bag (Trevor, 2026-10-28) or a mode's
	 * draft or choice.
	 */
	async function seatAndGo(gameId: string, to: 'board' | 'deal') {
		if (!seatPlayers()) return;
		await port.flush();
		await goto(
			to === 'deal'
				? resolve('/game/[gameId]/deal', { gameId })
				: resolve('/game/[gameId]', { gameId })
		);
	}

	/** The draw, or for a town of a mode game the next town's setup (Alternative game modes). */
	async function openDraw(gameId: string) {
		const town = await afterTownBag(gameId, await loadOfficialData());
		await goto(town?.href ?? resolve('/game/[gameId]/draw', { gameId }));
		town?.seed?.();
	}

	// Random only shows a selection the setup check accepts (Trevor, 2026-10-19: "do not show
	// an invalid draw"); when none fits, the selection stays and the toast says why.
	function random() {
		const result = validRandomSelection({
			// The game's own table and words (Ultimate Werewolf's, not Blood on the Clocktower's).
			script,
			players: s.players,
			// A fresh draw on every tap (Trevor, 2026-10-16), not a top-up of the current one,
			// except for the characters the Storyteller locked (Trevor, 2026-10-19).
			selection: {
				...Object.fromEntries([...required.keys()].map((id) => [id, 1])),
				...setupSelection.lockedSelection()
			},
			ruleCharacters: game ? ruleCharacterIds(game) : undefined,
			// A rule's Travellers come from the recommended ones: the script's and its edition's.
			scriptCharacters: travellersInBag ? [...choices, ...editionTravellers] : choices,
			// Players beyond 15 still need Travellers when the script lists too few: its
			// edition's next, then any other (Trevor, 2026-10-31).
			fallbackTravellers: [travellersInBag ? [] : editionTravellers, otherTravellers],
			scriptOrder,
			lookup,
			findByName,
			jinxes:
				data && script
					? scriptFacts(script.characters, data.jinxes, script.homebrewJinxes).jinxes
					: [],
			random: Math.random,
			travellersInBag
		});
		if (result.ok) {
			setupSelection.replace(result.selection);
			// New bluffs too, never one just chosen for the Demon (Trevor, 2026-10-23).
			bluffs.randomForAll();
		} else
			toast(
				t(s.locked.length > 0 ? 'setup.randomNoneLocked' : 'setup.randomNone'),
				result.problems[0]
			);
	}
</script>

{#snippet stepBar()}<SetupSteps {steps} />{/snippet}
{#snippet hiddenCharacters()}<SetupOffScript
		{port}
		hidden={steps.narrow && !steps.shows('characters')}
		onincomplete={(off) => (extrasIncomplete = off)}
	/>{/snippet}

<Page
	title={t(dealt ? 'setup.characters' : 'setup.buildTheBag')}
	sideFlow
	toolbar={steps.narrow && steps.shown ? stepBar : undefined}
>
	{#snippet actions()}{#if port.openGame}<JoinButton
				game={port.openGame}
			/>{/if}<!-- Seating
			from here (Trevor, 2026-10-31: players sit and count off while the Storyteller picks
			characters). --><IconButton
			icon="arrange"
			label={t('room.seating.title')}
			disabled={!ready || !game}
			onclick={() => void arrangeSeats(port, 'setup')}
		/>{/snippet}
	{#snippet side()}
		<div class="side-step" hidden={!steps.shows('players')}>
			<ErrorBoundary area="setup">
				<!-- The game, its script and every setting for it in one card, so one cog (Trevor,
				2026-12-18: settings go in their section, the header keeps one row). -->
				<PageSection title={t('setup.game')} card>
					<div class="game-card">
						<GameAndScript {game} {script} />
						<GameOptions {port} />
						<BagSettings {port} />
					</div>
				</PageSection>
				<!-- Who has connected, as players' phones see it (Trevor, 2026-10-29). -->
				<SetupCandles {game} />
				<PlayerCountSheet
					players={s.players}
					onChange={(n) => setupSelection.setPlayers(n)}
					maxPlayers={script ? scriptMaxPlayers(script.characters) : undefined}
					ruleset={analysis.ruleset}
				/>
				<!-- Under the Setup sheet: both are the technical side of the setup (Trevor, 2026-10-20). -->
				{#if ready && !dealt}
					<SetupCheckPanel
						{analysis}
						{plan}
						{jinxes}
						{warnings}
						{lookup}
						{own}
						onCheck={(id) => {
							checkingId = id;
							checkOpen = true;
						}}
						onStandIn={(id) => {
							askingFor = id;
							standInOpen = true;
						}}
					/>
				{/if}
				{#if !steps.narrow}{@render hiddenCharacters()}{/if}
			</ErrorBoundary>
		</div>
	{/snippet}

	<ErrorBoundary area="setup">
		{#if game && dealt}<SetupDealt {game} />{/if}
		{#if !steps.narrow && steps.shown}{@render stepBar()}{/if}
		<!-- Hidden characters a rule asks for hold the bag back: on a phone, with the characters. -->
		{#if steps.narrow}{@render hiddenCharacters()}{/if}
		{#if steps.shows('bluffs')}<BluffsStep {bluffs} chosen={ids} />{/if}
		<div class:off={dealt} inert={dealt !== undefined} hidden={!steps.shows('characters')}>
			<!--
			The counts, search and tools sit right above the characters at every width, sticky, with
			each type's heading held just beneath them (Trevor, 2026-10-22: desktop matches phones).
		-->
			<SelectionList
				{analysis}
				{travellers}
				{travellerLimits}
				characters={listed}
				selected={[...ids, ...inRule]}
				bind:query
				collapsibleKey="setup"
				surface="page"
				types={TYPES}
				keepTypes={outside}
				closedTypes={outside.filter(
					(type) => isRuleType(ruleset, type) || !(travellersChosenAtStart || travellersNeeded > 0)
				)}
				onSelect={(id) => {
					const character = lookup(id);
					if (character) toggle(character);
				}}
			>
				{#snippet tools()}
					<Button
						variant="quiet"
						icon="random"
						aria-label={t('setup.random')}
						disabled={!ready}
						onclick={random}><span class="random-label">{t('setup.randomShort')}</span></Button
					>
					<IconButton
						icon="selectedOnly"
						label={t('setup.selectedOnly')}
						aria-pressed={selectedOnly}
						disabled={!ready}
						onclick={() => (selectedOnly = !selectedOnly)}
					/>
					<IconButton
						icon="clearSelection"
						label={t('setup.clearSelection')}
						disabled={!ready || clearable === 0}
						onclick={() => (clearOpen = true)}
					/>
				{/snippet}
				{#snippet groupAside(type)}
					{#if outside.includes(type)}
						<IconButton
							icon="add"
							label={t('setup.addOfType', { type: typeLabel(type) })}
							disabled={!ready}
							onclick={() => (adding = type)}
						/>
					{/if}
				{/snippet}
				{#snippet item(character)}
					<CharacterChoice
						{character}
						copies={isRuleCharacter(character.type, ruleset)
							? inRule.has(character.id)
								? 1
								: 0
							: (s.selection[character.id] ?? 0)}
						duplicates={!isRuleCharacter(character.type, ruleset) &&
							canDuplicate(character, inPlay, duplicatesAllowed)}
						jinxedWith={jinxPartners[character.id]}
						offScript={offScriptIds.has(character.id)}
						bluff={bluffIds.has(character.id)}
						onToggle={() => toggle(character)}
						locked={s.locked.includes(character.id) || required.has(character.id)}
						onLock={isRuleCharacter(character.type, ruleset)
							? undefined
							: required.has(character.id)
								? () => explainRequired(character)
								: () => setupSelection.toggleLock(character.id)}
						onAddCopy={() => setupSelection.addCopy(character.id)}
						onRemoveCopy={() => setupSelection.removeCopy(character.id, () => held(character))}
					/>
				{/snippet}
			</SelectionList>
		</div>
	</ErrorBoundary>

	{#if game}
		<SetupBar
			gameId={game.gameId}
			{unbegun}
			back={steps.previous ?? startedFrom}
			deal={dealt}
			disabled={!ready || extrasIncomplete || (!dealt && plan.tiles.length === 0)}
			{sameBag}
			afterBag={towns?.after}
			step={steps.next}
			onNext={() => (dealt ? void seatAndGo(game.gameId, 'deal') : requestBuild())}
			onBoard={() => void seatAndGo(game.gameId, 'board')}
		/>
	{/if}
</Page>

{#if adding}
	{@const type = adding}
	<AddCharactersDialog
		bind:open={() => adding === type, (open) => (adding = open ? type : undefined)}
		title={t('setup.allOfType', { types: typePlural(type) })}
		types={[type]}
		characters={allOf(type)}
		selected={[...ids, ...inRule]}
		marker={(c) => (listedIds.has(c.id) ? undefined : t('setup.offScript'))}
		onToggle={(id) => {
			const character = lookup(id);
			if (character) toggle(character);
		}}
	/>
{/if}
<StandInDialog
	bind:open={standInOpen}
	standIn={askingStandIn}
	{lookup}
	onChoose={(shows) => askingFor && setupSelection.setStandIn(askingFor, shows)}
/>
<ConfirmDialog
	bind:open={clearOpen}
	title={t('setup.clear.title')}
	danger
	onConfirm={() => setupSelection.clear()}
>
	<p>
		{t(clearable < ids.length ? 'setup.clear.bodyLocked' : 'setup.clear.body', {
			count: clearable
		})}
	</p>
</ConfirmDialog>
<ConfirmDialog
	bind:open={errorsOpen}
	title={t('setup.errors.title')}
	description={t('setup.errors.description', { players: s.players })}
	onConfirm={() => requestBuild(true)}
>
	<ul class="errors" data-testid="build-errors">
		{#each errors as error, i (i)}<li><GlossaryText text={error} /></li>{/each}
	</ul>
</ConfirmDialog>
<OwnCharacterCheck
	bind:open={checkOpen}
	characterId={checkingId}
	{port}
	{inPlay}
	players={analysis.players}
/>
<ConfirmDialog bind:open={replaceOpen} title={t('setup.replace.title')} danger onConfirm={buildBag}>
	<p>
		{t('setup.replace.body', {
			count: drawnCount,
			total: bagTiles.length,
			tiles: plan.tiles.length
		})}
	</p>
</ConfirmDialog>

<style>
	/* A small phone keeps the room for the search: the icon alone, as its label says. */
	@media (max-width: 23.5rem) {
		.random-label {
			display: none;
		}
	}
	.side-step:not([hidden]) {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.game-card {
		display: grid;
		gap: var(--space-2);
	}
	.off {
		opacity: 0.4;
	}
	.errors {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding-inline-start: 1.2em;
	}
</style>
