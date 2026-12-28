/**
 * What the load check keeps in Workers KV, beside the maintenance plan: when admins are emailed,
 * and what the last check found (load-check.ts).
 */
import {
	LOAD_SETTINGS,
	parseLoadSettings,
	type LoadSettings
} from '../src/lib/core/protocol/admin/load-protocol.ts';
import type { LoadWarning } from '../src/lib/core/protocol/admin/load-warnings.ts';
import type { MaintenanceEnv } from './room-maintenance.ts';

const SETTINGS_KEY = 'load-settings';
/** Goes up when `LoadCheck` changes: a check kept another way reads as none. */
const CHECK_KEY = 'load-check:1';

export interface LoadCheck {
	open: LoadWarning[];
	/** None before the first check. */
	checkedAt?: number;
}

async function stored(env: MaintenanceEnv, key: string): Promise<unknown> {
	try {
		return await env.SITE?.get(key, 'json');
	} catch (error) {
		console.error(`load: ${key} not read`, String(error));
		return undefined;
	}
}

export const readLoadSettings = async (env: MaintenanceEnv): Promise<LoadSettings> =>
	parseLoadSettings(await stored(env, SETTINGS_KEY)) ?? LOAD_SETTINGS;

/** False where there is no place to keep them: a preview. */
export async function saveLoadSettings(
	env: MaintenanceEnv,
	settings: LoadSettings
): Promise<boolean> {
	await env.SITE?.put(SETTINGS_KEY, JSON.stringify(settings));
	return !!env.SITE;
}

export const readLoadCheck = async (env: MaintenanceEnv): Promise<LoadCheck> =>
	((await stored(env, CHECK_KEY)) as LoadCheck | null | undefined) ?? { open: [] };

export async function saveLoadCheck(env: MaintenanceEnv, check: LoadCheck): Promise<void> {
	await env.SITE?.put(CHECK_KEY, JSON.stringify(check));
}
