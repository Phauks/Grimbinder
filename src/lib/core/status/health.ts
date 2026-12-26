/**
 * What the status page's checks ask the site (worker/health.ts answers, worker/status/ asks):
 *
 *   GET /api/health          -> 200 while the server answers at all
 *   GET /api/health/<part>   -> 200 when that part works, 503 when it doesn't
 */
import type { StatusPart } from './status.ts';

export const HEALTH_API = '/api/health';

/** What the server can say of itself; whether the website opens is seen from outside. */
export type HealthPart = Exclude<StatusPart, 'site'>;

export const healthPath = (part: HealthPart): string => `${HEALTH_API}/${part}`;
