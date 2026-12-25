import { APP_NAME, REPOSITORY_URL } from '../src/lib/core/brand.ts';

/**
 * Sent with every request to the site of a Workshop connector or a collection's link: a
 * Worker's fetch otherwise names no client, which some sites (Google's among them) refuse.
 */
export const USER_AGENT = `Mozilla/5.0 (compatible; ${APP_NAME}/1.0; +${REPOSITORY_URL})`;
