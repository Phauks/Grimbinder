/**
 * Scripts fetched for a script's details, from BotC Scripts, the BOTC HomeBrew Wiki or
 * Bloodstar Clocktica through our Worker: once per page visit per script and version, shared by every view of a
 * script (Search, the Library) and by Save, so a script shown then saved is only asked for
 * once.
 */
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import {
	fetchBloodstarScript,
	fetchHomebrewScript,
	fetchLinkTarget,
	type FetchedScript
} from './fetch-script.ts';
import { fetchItemFile } from '#lib/features/workshop/workshop-api.ts';
import { fetchLinked } from './linked-scripts.ts';
import type { LoadTarget } from './script-providers.ts';

/** The rows whose script is fetched when shown. */
export type RemoteTarget = Extract<
	LoadTarget,
	{ kind: 'botcscripts' | 'connector' | 'homebrew' | 'bloodstar' | 'workshop' | 'linked' }
>;

const fetches = new SvelteMap<string, Promise<FetchedScript>>();
const fetched = new SvelteMap<string, FetchedScript>();
/** Scripts whose fetch failed: their details fall back to the character badges. */
const failed = new SvelteSet<string>();

function keyOf(target: RemoteTarget): string {
	switch (target.kind) {
		case 'botcscripts':
			return `botc:${JSON.stringify(target.ref)}`;
		case 'connector':
			return 'id' in target
				? `connector:${target.item}:id:${target.id}`
				: `connector:${target.item}:${target.number}:${target.version ?? ''}`;
		case 'homebrew':
			return `homebrew:${target.slug}`;
		case 'bloodstar':
			return `bloodstar:${target.script.user}/${target.script.edition}`;
		case 'workshop':
			return `workshop:${target.id}`;
		case 'linked':
			return `linked:${target.script.link}`;
	}
}

export function fetchRemote(target: RemoteTarget): Promise<FetchedScript> {
	const key = keyOf(target);
	let fetching = fetches.get(key);
	if (!fetching) {
		failed.delete(key);
		fetching = fetchTarget(target);
		fetches.set(key, fetching);
		fetching.then(
			(result) => fetched.set(key, result),
			() => {
				fetches.delete(key);
				failed.add(key);
			}
		);
	}
	return fetching;
}

/** A Workshop script as the Script check reads it, with where it came from. */
async function fetchWorkshopScript(id: string): Promise<FetchedScript> {
	const { file, version } = await fetchItemFile(id);
	return { text: JSON.stringify(file), source: { kind: 'workshop', id, workshopVersion: version } };
}

function fetchTarget(target: RemoteTarget): Promise<FetchedScript> {
	switch (target.kind) {
		case 'botcscripts':
			return fetchLinkTarget({ kind: 'botcscripts', ref: target.ref }, '');
		case 'connector':
			return fetchLinkTarget(target, '');
		case 'homebrew':
			return fetchHomebrewScript(target.slug);
		case 'bloodstar':
			return fetchBloodstarScript(target.script);
		case 'workshop':
			return fetchWorkshopScript(target.id);
		case 'linked':
			return fetchLinked(target.script);
	}
}

export function isRemote(target: LoadTarget | undefined): target is RemoteTarget {
	return (
		target?.kind === 'botcscripts' ||
		target?.kind === 'connector' ||
		target?.kind === 'homebrew' ||
		target?.kind === 'bloodstar' ||
		target?.kind === 'workshop' ||
		target?.kind === 'linked'
	);
}

export const remotePreviews = {
	/** The fetched script, once it has arrived. */
	get(target: RemoteTarget): FetchedScript | undefined {
		return fetched.get(keyOf(target));
	},
	failed(target: RemoteTarget): boolean {
		return failed.has(keyOf(target));
	}
};
