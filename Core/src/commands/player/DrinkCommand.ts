import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CommandDrinkCancelDrink,
	CommandDrinkNoAvailablePotion,
	CommandDrinkPacketReq
} from "../../../../Lib/src/packets/commands/CommandDrinkPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player from "../../core/database/game/models/Player";
import PlayerCookingRecipe from "../../core/database/game/models/PlayerCookingRecipe";
import {
	InventorySlot, InventorySlots
} from "../../core/database/game/models/InventorySlot";
import { Potion } from "../../data/Potion";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { ReactionCollectorRefuseReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	checkDrinkPotionMissions, consumePotion, drinkHealthPotion, toItemWithDetails
} from "../../core/utils/ItemUtils";
import {
	ReactionCollectorDrink,
	ReactionCollectorDrinkReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { ItemNature } from "../../../../Lib/src/constants/ItemConstants";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { runUnderAlterationsLock } from "../../core/alterations/PlayerAlterations";
import { drinkRemedyUnderLock } from "../../core/alterations/CookedRemedies";

/**
 * A time potion moves the travel on: not in a city, and not during an activity it cannot shorten (no drinking while
 * asleep)
 */
function canDrinkTimePotion(player: Player): boolean {
	return !player.insideCity && player.canShortenActivityWithTimePotion();
}

async function getDrinkablePotions(player: Player): Promise<InventorySlot[]> {
	await PlayerCookingRecipe.collectFirstDoses(player.id);
	return (await InventorySlots.getOfPlayer(player.id, true)).filter(item => {
		const potion = item.getItem() as Potion;
		return item.itemId !== 0
			&& item.isPotion()
			&& !potion.isFightPotion()
			&& (potion.nature !== ItemNature.TIME_SPEEDUP || canDrinkTimePotion(player));
	});
}

/**
 * Drink the potion of the chosen slot. A remedy is drunk under the lock of the alterations, since it cures the affection
 */
async function drinkPotionOfSlot(response: CrowniclesPacket[], player: Player, potionSlot: InventorySlot): Promise<void> {
	const potion = potionSlot.getItem() as Potion;
	if (potion.nature === ItemNature.HEALTH) {
		await drinkHealthPotion(response, potion, player, potionSlot.slot);
		return;
	}
	if (potion.isRemedy()) {
		await runUnderAlterationsLock(player, locked => drinkRemedyUnderLock(locked, {
			slot: potionSlot.slot,
			potion
		}, {
			response,
			notify: true
		}));
		return;
	}
	await consumePotion(response, potion, player, await InventorySlots.getPlayerActiveObjects(player.id));
	await player.drinkPotion(potionSlot.slot);
	await player.save();
	await checkDrinkPotionMissions(response, player, potion, await InventorySlots.getOfPlayer(player.id, true));
}

export default class DrinkCommand {
	@commandRequires(CommandDrinkPacketReq, {
		action: BLOCKABLE_ACTIONS.DRINK,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: [WhereAllowed.CONTINENT]
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandDrinkPacketReq, context: PacketContext): Promise<void> {
		const potions = await getDrinkablePotions(player);

		if (potions.length === 0) {
			response.push(makePacket(CommandDrinkNoAvailablePotion, {}));
			return;
		}

		const collector = new ReactionCollectorDrink(potions.map(i => toItemWithDetails(player, i.getItem()!, i.itemLevel, i.itemEnchantmentId)));

		const endCallback: EndCallback = async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]): Promise<void> => {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.DRINK);

			const reaction = collector.getFirstReaction();
			if (!reaction || reaction.reaction.type === ReactionCollectorRefuseReaction.name) {
				response.push(makePacket(CommandDrinkCancelDrink, {}));
				return;
			}

			const potionDetails = (reaction.reaction.data as ReactionCollectorDrinkReaction).potion;
			const potionSlot = potions.find(p => p.itemId === potionDetails.id && p.itemCategory === potionDetails.itemCategory);
			if (!potionSlot) {
				response.push(makePacket(CommandDrinkCancelDrink, {}));
				return;
			}
			await drinkPotionOfSlot(response, player, potionSlot);
		};

		const collectorPacket = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId],
				reactionLimit: 1
			},
			endCallback
		)
			.block(player.keycloakId, BlockingConstants.REASONS.DRINK)
			.build();

		response.push(collectorPacket);
	}
}
