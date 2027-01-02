/**
 * A game with no Storyteller whose hidden state is held for the table (Trevor, 2026-12-17: "A
 * game with no Storyteller keeps its hidden state on the room server, never on a player's
 * phone"). Each game is one `PartyRules`: the room server runs it for every phone, and a
 * single shared device can run the same rules itself. Seats are the players' places in
 * `names`, numbered from 0.
 */

/** A random number from 0 up to, not including, 1: the server's crypto in a room. */
export type Random = () => number;

/** Who acts: a seat, or the device that runs the table (the room's host). */
export type Actor = number | 'host';

export interface PartyRules<Setup, State, Action, SeatView, TableView> {
	/** The game's id in the registry, and in a room's `party.kind`. */
	readonly kind: string;
	readonly minPlayers: number;
	readonly maxPlayers: number;
	/** The setup as the host sent it, checked for `seats` players; none when it can't start. */
	parseSetup(raw: unknown, seats: number): Setup | null;
	/** A new game: deals, splits the table, starts the clock where the game has one. */
	start(setup: Setup, names: readonly string[], random: Random, now: number): State;
	/**
	 * Whether a stored game is one this build plays. A room keeps its game through a new build, so
	 * one saved in another format goes back to its lobby; without this every stored game is read.
	 */
	reads?(state: unknown): boolean;
	/** An action as a device sent it, checked for shape only. */
	parseAction(raw: unknown): Action | null;
	/** The game after `by` acts, or why it may not (a reason word, shown to no one but tests). */
	act(state: State, by: Actor, action: Action, random: Random, now: number): State | string;
	/** What seat `seat` alone may see. */
	seatView(state: State, seat: number, now: number): SeatView;
	/** What every device at the table may see. */
	tableView(state: State, now: number): TableView;
	/** Nothing is left to play: the game, or in one of rounds with no last one, the round, is over. */
	over(state: State): boolean;
	/** The seats that must act before the game goes on. */
	waitingOn(state: State, now: number): number[];
	/**
	 * Where each seat is, when the game keeps its players apart (Two Cabins): in the room's call
	 * people hear and see only those in the same place. None while everyone is together.
	 */
	places?(state: State): readonly number[] | undefined;
}

/** Any game's rules, as the registry and the room hold them. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each game's own types
export type AnyPartyRules = PartyRules<any, any, any, any, any>;
