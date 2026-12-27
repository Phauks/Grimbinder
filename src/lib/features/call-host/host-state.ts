/**
 * What the app's window for a call it carries shows (plan M197), from what the engine says
 * (`programs/call-host/engine/main.go`).
 */
export type HostStatus = 'idle' | 'connecting' | 'connected' | 'hosting' | 'ended' | 'outdated';

export interface HostPerson {
	name: string;
	/** Their network lets no direct connection through, so our relay passes their call on. */
	relay: boolean;
}

/** One line of the engine's. */
export type EngineEvent =
	| { type: 'status'; status: HostStatus; code?: string }
	| { type: 'figures'; game?: string; people?: HostPerson[]; up: number }
	| { type: 'speed'; up: number };

export interface HostState {
	status: HostStatus;
	code: string;
	game: string;
	people: HostPerson[];
	/** Upload used now, and what this connection has (0: not known), in Mbps. */
	up: number;
	have: number;
	/** Upload over the last two minutes, a bar for every `BAR` seconds, oldest first. */
	bars: number[];
	/** The seconds of the newest bar so far. */
	filling: number[];
}

export const BARS = 24;
const BAR = 5;
/** Above this share of what the connection has, the call is close to breaking up. */
const LOW = 0.85;

export const newHostState = (): HostState => ({
	status: 'idle',
	code: '',
	game: '',
	people: [],
	up: 0,
	have: 0,
	bars: Array<number>(BARS).fill(0),
	filling: []
});

export function hears(state: HostState, event: EngineEvent): HostState {
	switch (event.type) {
		case 'status':
			return {
				...state,
				status: event.status,
				code: event.code ?? '',
				...(['idle', 'ended', 'outdated'].includes(event.status) && { people: [], up: 0 })
			};
		case 'speed':
			return { ...state, have: event.up };
		case 'figures': {
			const filling = [...state.filling, event.up];
			const full = filling.length === BAR;
			const bar = filling.reduce((sum, up) => sum + up, 0) / BAR;
			return {
				...state,
				game: event.game ?? '',
				people: event.people ?? [],
				up: event.up,
				bars: full ? [...state.bars.slice(1), bar] : state.bars,
				filling: full ? [] : filling
			};
		}
		default:
			return state;
	}
}

/** Whether the call takes nearly all the upload this connection has. */
export const runsLow = ({ status, up, have }: HostState): boolean =>
	status === 'hosting' && have > 0 && up > have * LOW;

/** A bar's height, as a share of what the connection has, or of the highest one. */
export function barHeight({ bars, have }: HostState, bar: number): number {
	const top = Math.max(have, ...bars, 1);
	return Math.min(1, bar / top);
}

/** A join code as rooms show it. */
export const spacedCode = (code: string): string => code.replace(/^(\d{3})(\d{3})$/, '$1 $2');

/** Mbps as shown: whole from 20 up, else with one decimal. */
export const mbps = (up: number): string => (up >= 20 ? String(Math.round(up)) : up.toFixed(1));

/** One line of the engine's, or `null` when this window doesn't know its type. */
export function parseEngineLine(line: string): EngineEvent | null {
	try {
		const event = JSON.parse(line) as { type?: unknown };
		return ['status', 'figures', 'speed'].includes(String(event.type))
			? (event as EngineEvent)
			: null;
	} catch {
		return null;
	}
}
