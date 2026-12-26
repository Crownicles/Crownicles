import {
	MUSIC_PIECES, pieceOfFight, pieceOfPlace
} from "@/src/audio/MusicPiece";

describe("piece of a place", () => {
	it("plays the city only once inside, not on the way there", () => {
		expect(pieceOfPlace({
			inCity: true, mapTypeId: "ci"
		})).toBe(MUSIC_PIECES.CITY);
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "ci"
		})).toBe(MUSIC_PIECES.ROAD);
	});

	it("tells a forest of the island from one of the continent", () => {
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "fo"
		})).toBe(MUSIC_PIECES.FOREST);
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "fo", isOnPveIsland: true
		})).toBe(MUSIC_PIECES.ISLAND);
	});

	it("knows the water, the heights and the castle", () => {
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "ri"
		})).toBe(MUSIC_PIECES.WATER);
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "mo"
		})).toBe(MUSIC_PIECES.MOUNTAIN);
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "castleThrone"
		})).toBe(MUSIC_PIECES.CASTLE);
	});

	it("falls back on the road where no piece was written", () => {
		expect(pieceOfPlace({ inCity: false })).toBe(MUSIC_PIECES.ROAD);
		expect(pieceOfPlace({
			inCity: false, mapTypeId: "ro"
		})).toBe(MUSIC_PIECES.ROAD);
	});
});

describe("piece of a fight", () => {
	it("keeps the music of the bosses for them", () => {
		expect(pieceOfFight("spiritTree")).toBe(MUSIC_PIECES.BOSS);
		expect(pieceOfFight(undefined)).toBe(MUSIC_PIECES.FIGHT);
	});
});
