/** The headings folded on this device, on any group's page. Nobody else is told. */
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:folded-headings:v1';
/** The oldest are forgotten: a deleted group's stay until then. */
const MOST = 200;

function read(): string[] {
	const stored = readStored(KEY);
	return Array.isArray(stored) ? stored.filter((one) => typeof one === 'string') : [];
}

let folded = $state.raw(read());

const keyOf = (chat: string, heading: number) => `${chat} ${heading}`;

export const isFolded = (chat: string, heading: number): boolean =>
	folded.includes(keyOf(chat, heading));

export function fold(chat: string, heading: number, on: boolean): void {
	const key = keyOf(chat, heading);
	folded = [...folded.filter((one) => one !== key), ...(on ? [key] : [])].slice(-MOST);
	writeStored(KEY, folded.length ? folded : undefined);
}
