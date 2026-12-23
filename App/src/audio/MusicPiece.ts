/** The pieces written by `scripts/music`: the same theme, told differently depending on where the character is. */
export const MUSIC_PIECES = {
	ROAD: "road",
	CITY: "city",
	FOREST: "forest",
	ISLAND: "island",
	FIGHT: "fight"
} as const;
export type MusicPiece = typeof MUSIC_PIECES[keyof typeof MUSIC_PIECES];

/** The map types one crosses under the trees, or in their kind of silence. */
const FOREST_MAP_TYPES: readonly string[] = [
	"fo",
	"hauntedHouse",
	"mistyPath"
];

export type MusicPlace = {
	inCity: boolean; isOnPveIsland?: boolean | undefined; mapTypeId?: string | undefined;
};

/** A city is only heard once inside: on the way there, one is still on the road. */
export function pieceOfPlace({
	inCity, isOnPveIsland, mapTypeId
}: MusicPlace): MusicPiece {
	if (inCity) {
		return MUSIC_PIECES.CITY;
	}
	if (isOnPveIsland) {
		return MUSIC_PIECES.ISLAND;
	}
	return mapTypeId && FOREST_MAP_TYPES.includes(mapTypeId) ? MUSIC_PIECES.FOREST : MUSIC_PIECES.ROAD;
}
