/**
 * The New and Edit API key dialogs' Read and Write matrix as state: each category's own
 * switches (the whole category, parts added later included) and each part's.
 */
import {
	KEY_AREAS,
	READ_ONLY_AREAS,
	SERVED_AREAS,
	areaScope,
	partScope,
	type KeyAccess,
	type KeyArea,
	type KeyPart,
	type KeyScope
} from './account-keys.ts';

export type Switches = Record<KeyAccess, boolean>;
export interface AreaGrants {
	all: Switches;
	parts: Record<string, Switches>;
}
export type Grants = Record<KeyArea, AreaGrants>;

const ACCESSES: readonly KeyAccess[] = ['read', 'write'];
const AREAS = Object.keys(KEY_AREAS) as KeyArea[];

function partsOf(area: KeyArea): readonly KeyPart[] {
	return KEY_AREAS[area];
}

/** Whether `access` can be granted on `area` today. */
export function grantable(area: KeyArea, access: KeyAccess): boolean {
	return SERVED_AREAS.includes(area) && !(access === 'write' && READ_ONLY_AREAS.includes(area));
}

/** The switches a key's scopes turn on. */
export function grantsOf(scopes: readonly KeyScope[]): Grants {
	const grants = {} as Grants;
	for (const area of AREAS) {
		const all = { read: false, write: false };
		const parts: Record<string, Switches> = {};
		for (const access of ACCESSES) all[access] = scopes.includes(areaScope(area, access));
		for (const part of partsOf(area)) {
			parts[part] = {
				read: scopes.includes(partScope(area, part, 'read')),
				write: scopes.includes(partScope(area, part, 'write'))
			};
		}
		grants[area] = { all, parts };
	}
	return grants;
}

/**
 * The scopes the switches grant, in dialog order: a category switch alone stands for its parts,
 * and switches on categories the server doesn't serve yet grant nothing.
 */
export function scopesOf(grants: Grants): KeyScope[] {
	const scopes: KeyScope[] = [];
	for (const access of ACCESSES) {
		for (const area of AREAS) {
			if (!grantable(area, access)) continue;
			const { all, parts } = grants[area];
			if (all[access]) {
				scopes.push(areaScope(area, access));
				continue;
			}
			for (const part of partsOf(area)) {
				if (parts[part]?.[access]) scopes.push(partScope(area, part, access));
			}
		}
	}
	return scopes;
}

/** One category's access in a key's scopes: its whole category, or the parts named. */
export interface AreaSummary {
	area: KeyArea;
	read: 'all' | KeyPart[];
	write: 'all' | KeyPart[];
}

/** What each category a key may reach allows, in dialog order; categories it can't reach are left out. */
export function summarise(scopes: readonly KeyScope[]): AreaSummary[] {
	const grants = grantsOf(scopes);
	const summary: AreaSummary[] = [];
	for (const area of AREAS) {
		const { all, parts } = grants[area];
		const pick = (access: KeyAccess): 'all' | KeyPart[] =>
			all[access] ? 'all' : partsOf(area).filter((part) => parts[part][access]);
		const read = pick('read');
		const write = pick('write');
		if (read.length === 0 && write.length === 0) continue;
		summary.push({ area, read, write });
	}
	return summary;
}
