/** A random number from 0 up to, not including, 1, from the Worker's crypto (party games' deals). */
export const cryptoRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
