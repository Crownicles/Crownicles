import Player from "../database/game/models/Player";
import { Maps } from "../maps/Maps";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Scenery } from "../../../../Lib/src/types/Biome";
import { AlterationConstants } from "../../../../Lib/src/constants/AlterationConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";

/**
 * Sceneries where wet clothes dry without harm, even next to a cold or damp one
 */
const DRYING_SCENERIES: readonly Scenery[] = ["settlement", "desert"];

/**
 * What wet clothes drying on the character may give them in each harmful scenery, the first one around them counts
 */
const COLD_OF_SCENERIES: readonly {
	scenery: Scenery; affection: Effect;
}[] = [
	{
		scenery: "mountain", affection: Effect.FREEZING
	},
	{
		scenery: "swamp", affection: Effect.SICK
	},
	{
		scenery: "coast", affection: Effect.SICK
	}
];

/**
 * Draw what the player catches when the affection ends naturally: the cold in the mountains, a sickness in the swamps and
 * on the coast, by chance. Null when they catch nothing
 * @param player
 * @param ended - The affection that just ended naturally
 */
export function drawCaughtAffection(player: Player, ended: Effect): Effect | null {
	if (!ended.effects.catchesCold || player.isDead()) {
		return null;
	}
	const sceneries = Maps.getSceneriesAround(player);
	if (DRYING_SCENERIES.some(scenery => sceneries.includes(scenery))) {
		return null;
	}
	const cold = COLD_OF_SCENERIES.find(({ scenery }) => sceneries.includes(scenery));
	return cold && RandomUtils.crowniclesRandom.bool(AlterationConstants.CATCH_COLD_CHANCE) ? cold.affection : null;
}
