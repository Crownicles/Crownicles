/*
 * Names of the asteroids in the game world. The Célestrins named things with endings in -um and -ine; the name is drawn
 * from the designation given by NASA, so an asteroid coming back keeps its name
 */

const STARTS = [
	"Al",
	"Bel",
	"Cal",
	"Dor",
	"El",
	"Fer",
	"Gal",
	"Hel",
	"Ir",
	"Jov",
	"Kel",
	"Lum",
	"Mir",
	"Nev",
	"Or",
	"Pel",
	"Quor",
	"Sel",
	"Tal",
	"Ul",
	"Ver",
	"Xer",
	"Ys",
	"Zel"
] as const;

const VOWELS = [
	"a",
	"e",
	"i",
	"o",
	"u",
	"ae",
	"ia",
	"io"
] as const;

const CONSONANTS = [
	"l",
	"r",
	"n",
	"v",
	"th",
	"s",
	"d",
	"m",
	"ll",
	"ss",
	"nd",
	"rv"
] as const;

const ENDINGS = ["um", "ine"] as const;

const FNV_OFFSET = 0x811c9dc5;

const FNV_PRIME = 0x01000193;

/**
 * Stable 32-bit hash (FNV-1a) of a text, for the choices which must always be the same for the same phenomenon
 */
export function hashText(text: string): number {
	let hash = FNV_OFFSET;
	for (let index = 0; index < text.length; index++) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, FNV_PRIME) >>> 0;
	}
	return hash >>> 0;
}

/**
 * Name of an asteroid in the game world
 */
export function asteroidName(designation: string): string {
	let remaining = hashText(designation);
	const draw = <T>(values: readonly T[]): T => {
		const value = values[remaining % values.length];
		remaining = Math.floor(remaining / values.length);
		return value;
	};
	return `${draw(STARTS)}${draw(VOWELS)}${draw(CONSONANTS)}${draw(ENDINGS)}`;
}
