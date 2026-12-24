import type { Sound } from "@/src/audio/Sounds";
import type { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";

/** What lies under the feet on each map type; the roads, the villages and whatever comes later are beaten earth. */
const DASH_OF_MAP_TYPE: Partial<Record<string, Sound>> = {
	ci: "dashStone",
	mo: "dashStone",
	castleEntrance: "dashStone",
	abyss: "dashStone",
	cavern: "dashStone",
	crystalCavern: "dashStone",
	undergroundLake: "dashStone",
	mine: "dashStone",
	ruins: "dashStone",
	volcano: "dashStone",
	dragonsNest: "dashStone",
	blessedDoors: "dashStone",
	fo: "dashGrass",
	pl: "dashGrass",
	la: "dashGrass",
	ri: "dashGrass",
	creek: "dashGrass",
	mistyPath: "dashGrass",
	be: "dashSand",
	de: "dashSand",
	iceBeach: "dashSnow",
	icePeak: "dashSnow",
	tundra: "dashSnow"
};

const HALFWAY = 0.5;

/** A token spent on the road: the run is heard on the ground of the nearer end of it. On a boat nobody runs. */
export function soundOfDash({
	startMap, endMap, isOnBoat
}: Pick<ReportTravelSummaryRes, "startMap" | "endMap" | "isOnBoat">, reaches: number): Sound {
	if (isOnBoat) {
		return "token";
	}
	return DASH_OF_MAP_TYPE[(reaches < HALFWAY ? startMap : endMap).type] ?? "dashEarth";
}
