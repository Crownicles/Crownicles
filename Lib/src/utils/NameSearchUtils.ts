/**
 * Name reduced to what a person remembers of it: neither its case, its accents, its spaces nor its decorations
 */
export function normalizeName(name: string): string {
	return name.normalize("NFD")
		.replace(/[^\p{Letter}\p{Number}]/gu, "")
		.toLowerCase();
}

/**
 * Number of letters to add, remove or replace to turn a text into another (Levenshtein distance)
 */
export function getEditDistance(first: string, second: string): number {
	let previousRow = Array.from({ length: second.length + 1 }, (_value, index) => index);
	for (let i = 1; i <= first.length; i++) {
		const row = [i];
		for (let j = 1; j <= second.length; j++) {
			const replacement = previousRow[j - 1] + (first[i - 1] === second[j - 1] ? 0 : 1);
			row.push(Math.min(previousRow[j] + 1, row[j - 1] + 1, replacement));
		}
		previousRow = row;
	}
	return previousRow[second.length];
}

export type NameSearchResult<T> = {

	/** Candidates with the closest name, empty when even the closest one is too different */
	matches: T[];

	/** Candidates with the closest names, the closest first, to suggest them when nothing matches */
	closest: T[];
};

const CLOSEST_COUNT = 5;

/**
 * One mistake is forgiven, and another one every five letters
 */
const LETTERS_PER_MISTAKE = 5;

/**
 * Find candidates by a name possibly misspelled
 * @param name
 * @param candidates
 * @param getName
 */
export function searchByName<T>(name: string, candidates: T[], getName: (candidate: T) => string): NameSearchResult<T> {
	const searchedName = normalizeName(name);
	const ranking = candidates
		.map(candidate => ({
			candidate, distance: getEditDistance(searchedName, normalizeName(getName(candidate)))
		}))
		.sort((first, second) => first.distance - second.distance);
	const maxDistance = Math.max(1, Math.floor(searchedName.length / LETTERS_PER_MISTAKE));
	const bestDistance = ranking.at(0)?.distance ?? Infinity;
	return {
		matches: bestDistance <= maxDistance
			? ranking.filter(({ distance }) => distance === bestDistance).map(({ candidate }) => candidate)
			: [],
		closest: ranking.slice(0, CLOSEST_COUNT).map(({ candidate }) => candidate)
	};
}
