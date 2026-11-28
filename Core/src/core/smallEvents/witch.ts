/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	WitchAction, WitchActionDataController
} from "../../data/WitchAction";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { SmallEventWitchResultPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventWitchPacket";
import {
	generateRandomItem, GenerateRandomItemOptions, giveItemToPlayer
} from "../utils/ItemUtils";
import {
	ItemCategory, ItemNature
} from "../../../../Lib/src/constants/ItemConstants";
import Player from "../database/game/models/Player";
import { GenericItem } from "../../data/GenericItem";
import {
	ReactionCollectorWitch,
	ReactionCollectorWitchReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorWitch";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { WitchActionOutcomeType } from "../../../../Lib/src/types/WitchActionOutcomeType";
import { Effect } from "../../../../Lib/src/types/Effect";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";
import { RecipeDiscoveryService } from "../cooking/RecipeDiscoveryService";
import { notifyRecipesDiscovered } from "../quests/CookingRecipesQuest";
import { RecipeDisplayInfo } from "../../../../Lib/src/types/CookingTypes";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";


type WitchEventSelection = {
	randomAdvice: WitchAction;
	randomIngredient: WitchAction;
	fullRandom: WitchAction;
	optional?: WitchAction;
};

/**
 * Returns an object composed of three random witch events
 * @param isMage true if the player is a mage
 */
function getRandomWitchEvents(isMage: boolean): WitchEventSelection {
	const randomAdvice = WitchActionDataController.instance.getRandomWitchEventByType(false);
	const randomIngredient = WitchActionDataController.instance.getRandomWitchEventByType(true);
	const fullRandom = WitchActionDataController.instance.getRandomWitchAction([randomAdvice, randomIngredient]);
	if (isMage) {
		// A mage can get an additional random event
		const optional = WitchActionDataController.instance.getRandomWitchAction(
			[
				randomAdvice,
				randomIngredient,
				fullRandom,
				WitchActionDataController.instance.getDoNothing()
			]
		);
		return {
			randomAdvice,
			randomIngredient,
			optional,
			fullRandom
		};
	}
	return {
		randomAdvice,
		randomIngredient,
		fullRandom
	};
}


/**
 * Give a specific potion to a player
 * @param context
 * @param player
 * @param potionToGive
 * @param response
 */
async function givePotion(context: PacketContext, player: Player, potionToGive: GenericItem, response: CrowniclesPacket[]): Promise<void> {
	await giveItemToPlayer(response, context, player, potionToGive);
}

/**
 * Execute the relevant action for the selected event and outcome
 * @param outcome
 * @param selectedEvent
 * @param context
 * @param player
 * @param response
 */
async function applyOutcome(outcome: WitchActionOutcomeType, selectedEvent: WitchAction, context: PacketContext, player: Player, response: CrowniclesPacket[]): Promise<RecipeDisplayInfo | undefined> {
	if (selectedEvent.forceEffect || outcome === WitchActionOutcomeType.EFFECT) {
		await selectedEvent.giveEffect(player);
	}
	if (outcome === WitchActionOutcomeType.LIFE_LOSS) {
		await player.addHealth({
			amount: -SmallEventConstants.WITCH.BASE_LIFE_POINTS_REMOVED_AMOUNT,
			response,
			reason: NumberChangeReason.SMALL_EVENT
		});
	}
	else if (outcome === WitchActionOutcomeType.POTION) {
		const potionToGive: GenerateRandomItemOptions = selectedEvent.generatePotionWitchAction() ?? {};
		potionToGive.itemCategory = ItemCategory.POTION;
		await givePotion(
			context,
			player,
			generateRandomItem(potionToGive),
			response
		);

		// Discover a cooking recipe matching the potion nature
		const potionNature = potionToGive.subType ?? ItemNature.NONE;
		const discovered = await RecipeDiscoveryService.discoverWitchRecipe(player, potionNature);
		if (discovered) {
			await player.save();
			return RecipeDiscoveryService.toDisplayInfo(discovered);
		}
	}
	await player.save();
	return undefined;
}

function getEndCallback(player: Player): EndCallback {
	return async (collector, response) => {
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.WITCH_CHOOSE);

		await withLockedPlayerAndMissionsSafe(player, "witch endCallback", lockedPlayer =>
			runWitchEndCallbackUnderLock(lockedPlayer, collector, response));
	};
}

async function runWitchEndCallbackUnderLock(
	player: Locked<Player>,
	collector: ReactionCollectorInstance,
	response: CrowniclesPacket[]
): Promise<void> {
	const reaction = collector.getFirstReaction();
	const selectedEvent = reaction
		? WitchActionDataController.instance.getById((reaction.reaction.data as ReactionCollectorWitchReaction).id) ?? WitchActionDataController.instance.getDoNothing()
		: WitchActionDataController.instance.getDoNothing();
	const outcome = selectedEvent.generateOutcome();

	const resultPacket = makePacket(SmallEventWitchResultPacket, {
		outcome,
		ingredientId: selectedEvent.id,
		isIngredient: selectedEvent.isIngredient,
		forceEffect: selectedEvent.forceEffect,
		effectId: selectedEvent.effectName ?? Effect.OCCUPIED.id,
		timeLost: selectedEvent.timePenalty,
		lifeLoss: SmallEventConstants.WITCH.BASE_LIFE_POINTS_REMOVED_AMOUNT
	});

	// There is a chance that the player will get a no effect potion, no matter what he chose
	if (RandomUtils.crowniclesRandom.bool(SmallEventConstants.WITCH.NO_EFFECT_CHANCE)) {
		if (selectedEvent.forceEffect) {
			await selectedEvent.giveEffect(player);
		}
		resultPacket.outcome = WitchActionOutcomeType.POTION;

		response.push(resultPacket);
		const potionToGive = generateRandomItem({
			itemCategory: ItemCategory.POTION,
			subType: ItemNature.NONE
		});
		await givePotion(collector.context, player, potionToGive, response);
		return;
	}

	const discoveredRecipe = await applyOutcome(outcome, selectedEvent, collector.context, player, response);
	if (discoveredRecipe) {
		resultPacket.discoveredRecipe = discoveredRecipe;
	}

	response.push(resultPacket);
	if (discoveredRecipe) {
		await notifyRecipesDiscovered(response, player, [discoveredRecipe]);
	}

	await selectedEvent.checkMissionsWitchAction(player, outcome, response);
}

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,

	executeSmallEvent: (player, {
		response, context, testArgs
	}) => {
		const events: WitchEventSelection = testArgs
			? {
				randomAdvice: WitchActionDataController.instance.getById(testArgs[0])!,
				randomIngredient: WitchActionDataController.instance.getById(testArgs[1])!,
				fullRandom: WitchActionDataController.instance.getById(testArgs[2])!
			}
			: getRandomWitchEvents(player.class === ClassConstants.CLASSES_ID.MYSTIC_MAGE);

		const collector = new ReactionCollectorWitch(
			Object.values(events)
				.map(event => ({ id: event.id }))
		);

		const packet = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId]
			},
			getEndCallback(player)
		)
			.block(player.keycloakId, BlockingConstants.REASONS.WITCH_CHOOSE)
			.build();

		response.push(packet);
	}
};
