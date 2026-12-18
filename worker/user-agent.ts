import { APP_NAME, REPOSITORY_URL } from '../src/lib/core/brand.ts';

/**
 * Sent with every request to another site for the stored script copies (`mirror.ts`): a
 * Worker's fetch otherwise names no client, which some sites (Google's among them) refuse.
 */
export const USER_AGENT = `Mozilla/5.0 (compatible; ${APP_NAME}/1.0; +${REPOSITORY_URL})`;
