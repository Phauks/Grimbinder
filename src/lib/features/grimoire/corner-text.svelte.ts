/**
 * The words of the game's info on the board, from the lines the Storyteller's eyes show
 * (corner-lines.ts): the Storyteller's line under the reminder bank (BoardInfoLine) and the
 * corner of a player's grim (BoardCorner) say the same things, each in its own layout.
 */
import type { ScriptMeta } from '#lib/core/data/index.ts';
import * as gameClock from '#lib/core/rules/game-clock.ts';
import type { PublicCorner } from '#lib/core/sync/public-projection.ts';
import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import { phaseText } from '#lib/features/reference/phase-text.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What the words are made from, fresh on each call. */
export interface CornerSource {
	meta?: ScriptMeta;
	storytellerName?: string;
	corner?: PublicCorner;
	roomCode?: string;
}

export class CornerText {
	#source: () => CornerSource;
	#now = $state(Date.now());

	/** Made while a component is set up: Game time ticks for as long as it is shown. */
	constructor(source: () => CornerSource) {
		this.#source = source;
		$effect(() => {
			const time = this.#corner?.gameTime;
			if (time?.startedAt === undefined || time.endedAt !== undefined) return;
			this.#now = Date.now();
			const tick = setInterval(() => (this.#now = Date.now()), 1000);
			return () => clearInterval(tick);
		});
	}

	readonly #meta = $derived.by(() => this.#source().meta);
	readonly #corner = $derived.by(() => this.#source().corner);

	/**
	 * The script's name: always shown, unless the script itself asks not to (Trevor, 2026-10-23:
	 * "always show script name and author on board, remove as an option").
	 */
	readonly name = $derived(this.#meta?.hideTitle ? undefined : this.#meta?.name);
	/** The game being played (Trevor, 2026-12-17: "we need to include the game name"). */
	readonly game = $derived(this.#corner?.game);
	readonly author = $derived(this.#corner?.author === false ? undefined : this.#meta?.author);
	readonly version = $derived(this.#corner?.version);
	readonly players = $derived(this.#corner?.players);
	/** Who runs the game (Trevor, 2026-10-23); nothing when unnamed. */
	readonly storyteller = $derived.by(() =>
		this.#corner?.storyteller === false
			? undefined
			: this.#source().storytellerName?.trim() || undefined
	);
	readonly watchers = $derived(this.#corner?.watchers ?? 0);

	readonly #modes = $derived(this.#corner?.modes ?? []);
	/**
	 * A town's script is named after its mode ("Two Towns and a Boomdandy 1"): the name then
	 * says it once, in the mode's colour, rather than twice (Trevor, 2026-10-18).
	 */
	readonly modeInName = $derived(
		this.#modes.length > 0 &&
			(this.#meta?.name ?? '').toLowerCase().startsWith(this.#modes[0].toLowerCase())
	);
	/** The mode, then each special rule (Trevor, 2026-10-19). */
	readonly modes = $derived(this.modeInName ? this.#modes.slice(1) : this.#modes);

	/**
	 * The room's join code, to read without opening Share (Trevor, 2026-10-22); "None" before a
	 * room opens, so nothing moves when its code arrives. Nothing when it is switched off.
	 */
	readonly joinCode = $derived.by(() => {
		if (!this.#corner?.joinCode) return undefined;
		const code = this.#source().roomCode;
		return code ? formatRoomCode(code) : t('common.none');
	});
	/**
	 * The night or day in play (Trevor, 2026-10-23), with its own eye (Trevor, 2026-10-26).
	 * Setup before the first night, so nothing moves then.
	 */
	readonly phase = $derived(this.#corner?.phase ? phaseText(this.#corner.phase) : undefined);
	/**
	 * How long the game has run, from Start game to End game (Trevor, 2026-10-23): 0:00 before
	 * the first night, in place so nothing moves when it starts (Trevor, 2026-10-26: "game time
	 * should no longer say setup").
	 */
	readonly gameTime = $derived.by(() => {
		const time = this.#corner?.gameTime;
		if (!time) return undefined;
		if (!time.begun) return gameClock.formatGameLength(0);
		const { startedAt, endedAt } = time;
		if (startedAt === undefined) return t('common.none');
		return gameClock.formatGameLength(
			gameClock.gameLength(startedAt, Math.max(this.#now, startedAt), endedAt)
		);
	});
}
