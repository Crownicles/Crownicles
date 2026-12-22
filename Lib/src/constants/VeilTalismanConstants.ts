import { PVEConstants } from "./PVEConstants";
import {
	asHours, hoursToMilliseconds
} from "../utils/TimeUtils";
import {
	QuestStepId, QUEST_IDS
} from "./QuestConstants";

export type VeilQuestStepId = QuestStepId<typeof QUEST_IDS.VEIL_TALISMAN>;

/**
 * Quantity of a material Brann asks for
 */
export type VeilMaterial = {
	materialId: number;
	quantity: number;
};

/**
 * The quest of Brann, the former champion of the arena, which ends with the veil talisman
 */
export abstract class VeilTalismanConstants {
	static readonly SMALL_EVENT_NAME = "arenaVeteran";

	/**
	 * Encounters telling the story of Brann, in order, before he entrusts his first task
	 */
	static readonly INTRO_ENCOUNTERS = 2;

	/**
	 * Level from which Brann entrusts his tasks
	 */
	static readonly MIN_LEVEL = 40;

	static readonly RANKED_FIGHTS = 15;

	static readonly WEAKENED_FIGHTS = 3;

	static readonly ISLAND_BOSSES = 6;

	/**
	 * Price of the royal blacksmith to set the crystals
	 */
	static readonly SETTING_PRICE = 30_000;

	/**
	 * Share of the energy needed to fight the duel, the same as for a ranked fight, in percents
	 */
	static readonly DUEL_MINIMAL_ENERGY_PERCENT = Math.round(PVEConstants.MINIMAL_ENERGY_RATIO * 100);

	/**
	 * Time without meeting Brann after which he is guaranteed again to a player who has yet to win the duel
	 */
	static readonly DUEL_GUARANTEE_DELAY_MS = hoursToMilliseconds(asHours(24));

	/**
	 * Monster of the final duel, the old rival of Brann
	 */
	static readonly RIVAL_MONSTER_ID = "sorren";

	/**
	 * Action of the duel in which the rival thinks he has already won. It is not one of the monster actions of the fights:
	 * Sir Rowan does not teach it
	 */
	static readonly OVERCONFIDENCE_ACTION_ID = "overconfidence";

	/**
	 * Share of the energy of the player under which the rival thinks he has already won
	 */
	static readonly OVERCONFIDENCE_ENERGY_RATIO = 0.35;

	static readonly MATERIALS = {

		// Silk mesh, linen thread, silver dust
		veilWeave: [
			{
				materialId: 75, quantity: 4
			},
			{
				materialId: 37, quantity: 15
			},
			{
				materialId: 77, quantity: 15
			}
		],

		// Amethyst crystal, elemental tear, moonstone
		crystals: [
			{
				materialId: 5, quantity: 5
			},
			{
				materialId: 33, quantity: 8
			},
			{
				materialId: 53, quantity: 8
			}
		]
	} as const satisfies Partial<Record<VeilQuestStepId, readonly VeilMaterial[]>>;
}
