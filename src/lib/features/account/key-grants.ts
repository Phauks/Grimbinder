/**
 * The New and Edit API key dialogs' Read and Write matrix as state: each category's own
 * switches (the whole category, parts added later included) and each part's.
 */
import {
	KEY_AREAS,
	READ_ONLY_AREAS,
	SERVED_AREAS,
	UNSERVED_SCOPES,
	areaScope,
	isNamedOnly,
	partScope,
	type KeyAccess,
	type KeyArea,
	type KeyPart,
	type KeyScope
} from '#lib/core/protocol/account/account-keys.ts';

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
export function grantable(area: KeyArea, access: KeyAccess, part?: KeyPart): boolean {
	return (
		SERVED_AREAS.includes(area) &&
		!(access === 'write' && READ_ONLY_AREAS.includes(area)) &&
		!UNSERVED_SCOPES.includes(
			part === undefined ? areaScope(area, access) : partScope(area, part, access)
		)
	);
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

/** Whether a category's own switch reaches `part` of it. */
const covers = (area: KeyArea, part: KeyPart | undefined, access: KeyAccess): boolean =>
	part === undefined || !isNamedOnly(partScope(area, part, access));

/**
 * Whether a switch shows on: its own, its category's, or (for Read) the Write beside it, since
 * write includes read. `part` undefined is the category's own switch.
 */
export function switchOn(
	grants: Grants,
	area: KeyArea,
	part: KeyPart | undefined,
	access: KeyAccess
): boolean {
	// A part the server doesn't serve to keys shows off, even under its category's switch.
	if (part !== undefined && !grantable(area, access, part)) return false;
	const own = (a: KeyAccess) =>
		(grants[area].all[a] && covers(area, part, access)) ||
		(part !== undefined && grants[area].parts[part][a]);
	return own(access) || (access === 'read' && own('write'));
}

/** Whether a switch is held by another one that covers it (its category's, or Write's). */
export function switchHeld(
	grants: Grants,
	area: KeyArea,
	part: KeyPart | undefined,
	access: KeyAccess
): boolean {
	const { all } = grants[area];
	if (part !== undefined && all[access] && covers(area, part, access)) return true;
	return (
		access === 'read' &&
		((part !== undefined && all.write) || switchOn(grants, area, part, 'write'))
	);
}

/**
 * The scopes the switches grant, in dialog order: a category switch alone stands for its parts,
 * Write for the Read beside it, and switches on categories the server doesn't serve yet grant
 * nothing.
 */
export function scopesOf(grants: Grants): KeyScope[] {
	const scopes: KeyScope[] = [];
	for (const access of ACCESSES) {
		for (const area of AREAS) {
			const whole = grants[area].all[access] && grantable(area, access);
			if (whole && !switchHeld(grants, area, undefined, access)) {
				scopes.push(areaScope(area, access));
			}
			for (const part of partsOf(area)) {
				if (
					!(whole && covers(area, part, access)) &&
					grants[area].parts[part][access] &&
					grantable(area, access, part) &&
					!switchHeld(grants, area, part, access)
				) {
					scopes.push(partScope(area, part, access));
				}
			}
		}
	}
	return scopes;
}

/** One category's access in a key's scopes: its whole category, or the parts named. */
export interface AreaSummary {
	area: KeyArea;
	/** Everything it may read, what it may write included (write includes read). */
	read: 'all' | KeyPart[];
	write: 'all' | KeyPart[];
}

/**
 * The Read and Write of each category a key reaches, in dialog order, as a key's card shows
 * them; categories it can't reach are left out.
 */
export function summarise(scopes: readonly KeyScope[]): AreaSummary[] {
	const grants = grantsOf(scopes);
	const summary: AreaSummary[] = [];
	for (const area of AREAS) {
		const { all } = grants[area];
		const on = (access: KeyAccess) =>
			partsOf(area).filter((part) => switchOn(grants, area, part, access));
		const read: 'all' | KeyPart[] = all.read || all.write ? 'all' : on('read');
		const writes = on('write');
		const write: 'all' | KeyPart[] =
			all.write && writes.length === partsOf(area).length ? 'all' : writes;
		if (read.length === 0) continue;
		summary.push({ area, read, write });
	}
	return summary;
}
