import { DurableObject } from 'cloudflare:workers';

/**
 * Held our own copies of other sites' script lists until each site became a Workshop connector or
 * collection (Trevor, 2026-12-24). Nothing reads or writes it now. Its class stays because taking
 * it out deletes what it stored, which `scripts/durable-objects.test.ts` allows only on Trevor's
 * word.
 */
export class ScriptMirror extends DurableObject {}
