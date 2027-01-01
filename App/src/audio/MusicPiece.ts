/** The pieces written by `scripts/music`: the same theme, told differently depending on where the character is. */
export const MUSIC_PIECES = {
	ROAD: "road",
	CITY: "city",
	FOREST: "forest",
	WATER: "water",
	MOUNTAIN: "mountain",
	CASTLE: "castle",
	ISLAND: "island",
	FIGHT: "fight",
	BOSS: "boss"
} as const;
export type MusicPiece = typeof MUSIC_PIECES[keyof typeof MUSIC_PIECES];

/** What each map type of the continent sounds like; the others are the road. */
const PIECE_OF_MAP_TYPE: Partial<Record<string, MusicPiece>> = {
	fo: MUSIC_PIECES.FOREST,
	hauntedHouse: MUSIC_PIECES.FOREST,
	mistyPath: MUSIC_PIECES.FOREST,
	be: MUSIC_PIECES.WATER,
	la: MUSIC_PIECES.WATER,
	ri: MUSIC_PIECES.WATER,
	mo: MUSIC_PIECES.MOUNTAIN,
	de: MUSIC_PIECES.MOUNTAIN,
	castleEntrance: MUSIC_PIECES.CASTLE,
	castleThrone: MUSIC_PIECES.CASTLE
};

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
	return (mapTypeId && PIECE_OF_MAP_TYPE[mapTypeId]) || MUSIC_PIECES.ROAD;
}

/** The bosses of the island have a music of their own; a duel, friendly or not, is a duel. */
export function pieceOfFight(monsterId: string | undefined): MusicPiece {
	return monsterId ? MUSIC_PIECES.BOSS : MUSIC_PIECES.FIGHT;
}
