import {
	QUEST_IDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import {
	VeilMaterial, VeilQuestStepId, VeilTalismanConstants
} from "../../../../Lib/src/constants/VeilTalismanConstants";
import { QuestStepObjective } from "../../../../Lib/src/types/QuestProgress";
import Player from "../database/game/models/Player";
import { Materials } from "../database/game/models/Material";
import { PlayerTalismans } from "../database/game/models/PlayerTalismans";
import { LogsQuestRequests } from "../database/logs/requests/LogsQuestRequests";

type ObjectivesReader = (player: Player, since: Date) => Promise<QuestStepObjective[]>;

export type VeilQuestState = Pick<PlayerTalismans, "veilQuestStep" | "veilQuestStepDate">;

function objective(done: number, required: number): QuestStepObjective {
	return {
		done: Math.min(done, required), required
	};
}

function readMaterials(materials: readonly VeilMaterial[]): ObjectivesReader {
	return async player => {
		const owned = new Map((await Materials.getPlayerMaterials(player.id)).map(material => [material.materialId, material.quantity]));
		return materials.map(({
			materialId, quantity
		}) => ({
			materialId, ...objective(owned.get(materialId) ?? 0, quantity)
		}));
	};
}

/**
 * How each step is counted. Everything but the materials only counts from the moment Brann entrusted the step.
 * The setting by the royal blacksmith and the duel are done at once: nothing to count
 */
const STEP_OBJECTIVES: Partial<Record<VeilQuestStepId, ObjectivesReader>> = {
	arenaFights: async (player, since) => [objective(await LogsQuestRequests.countRankedFightsSince(player.keycloakId, since), VeilTalismanConstants.RANKED_FIGHTS)],
	weakenedFights: async (player, since) => [objective(await LogsQuestRequests.countRankedFightsSince(player.keycloakId, since, true), VeilTalismanConstants.WEAKENED_FIGHTS)],
	veilWeave: readMaterials(VeilTalismanConstants.MATERIALS.veilWeave),
	islandBosses: async (player, since) => [objective(await LogsQuestRequests.countDifferentBossesBeatenSince(player.keycloakId, since), VeilTalismanConstants.ISLAND_BOSSES)],
	crystals: readMaterials(VeilTalismanConstants.MATERIALS.crystals)
};

/**
 * Step of the quest the player is on, undefined once the quest is completed
 */
export function getCurrentVeilStep(quest: VeilQuestState): VeilQuestStepId | undefined {
	return QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN].at(quest.veilQuestStep);
}

/**
 * How far the player is in the current step of the quest, undefined when it is not entrusted yet or has nothing to count
 */
export async function getVeilStepObjectives(player: Player, quest: VeilQuestState): Promise<QuestStepObjective[] | undefined> {
	const step = getCurrentVeilStep(quest);
	if (!step || !quest.veilQuestStepDate) {
		return undefined;
	}
	return await STEP_OBJECTIVES[step]?.(player, quest.veilQuestStepDate);
}

/**
 * Whether Brann can validate the step from its objectives
 */
export function areObjectivesReached(objectives: QuestStepObjective[] | undefined): boolean {
	return objectives !== undefined && objectives.every(({
		done, required
	}) => done >= required);
}
