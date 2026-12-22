import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CommandDrinkCancelDrink,
	CommandDrinkNoAvailablePotion,
	CommandDrinkPacketReq,
	CommandDrinkUselessRemedy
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
	checkDrinkPotionMissions, consumePotion, drinkHealthPotion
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
import {
	buildDrinkChoices, DrinkChoice
} from "./InventoryPotionUtils";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { withLockedPlayerAndMissionsSafe } from "../../core/utils/withLockedPlayerAndMissionsSafe";
import { bufferUntilCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";

/**
 * A time potion moves the travel on: not in a city, and not during an activity it cannot shorten (no drinking while
 * asleep)
 */
function canDrinkTimePotion(player: Player): boolean {
	return !player.insideCity && player.canShortenActivityWithTimePotion();
}

async function getDrinkablePotions(player: Player): Promise<InventorySlot[]> {
	return (await InventorySlots.getOfPlayer(player.id, true)).filter(item => {
		const potion = item.getItem() as Potion;
		return item.itemId !== 0
			&& item.isPotion()
			&& !potion.isFightPotion()
			&& (potion.nature !== ItemNature.TIME_SPEEDUP || canDrinkTimePotion(player));
	});
}

/**
 * Several front ends may confirm the same potion from menus opened at different times: what the player may drink is read
 * again under the lock
 */
async function drinkOrdinaryPotionUnderLock(response: CrowniclesPacket[], player: Locked<Player>, expectedSlot: InventorySlot): Promise<void> {
	const potionSlot = (await getDrinkablePotions(player)).find(slot => slot.slot === expectedSlot.slot && slot.itemId === expectedSlot.itemId);
	if (!potionSlot) {
		response.push(makePacket(CommandDrinkCancelDrink, {}));
		return;
	}
	const potion = potionSlot.getItem() as Potion;
	await consumePotion(response, potion, player, await InventorySlots.getPlayerActiveObjects(player.id));
	await player.drinkPotion(potionSlot.slot);
	await player.save();
	await checkDrinkPotionMissions(response, player, potion, await InventorySlots.getOfPlayer(player.id, true));
}

async function drinkPotionOfSlot(response: CrowniclesPacket[], player: Player, choice: DrinkChoice): Promise<void> {
	const {
		potionSlot, secondSlot, reaction
	} = choice;
	const potion = potionSlot.getItem() as Potion;
	if (potion.nature === ItemNature.HEALTH) {
		await drinkHealthPotion(response, potion, player, potionSlot.slot);
		return;
	}
	if (potion.isRemedy()) {
		await runUnderAlterationsLock(player, locked => bufferUntilCommit(response, packets => drinkRemedyUnderLock(locked, {
			slot: potionSlot.slot,
			potion,
			expectedAffectionId: reaction.cure?.affectionId,
			...secondSlot === undefined ? {} : { secondSlot }
		}, {
			response: packets,
			notify: true
		})));
		return;
	}
	await withLockedPlayerAndMissionsSafe(player, "DrinkCommand confirmation", locked => drinkOrdinaryPotionUnderLock(response, locked, potionSlot));
}

function getDrinkEndCallback(player: Player, choices: DrinkChoice[]): EndCallback {
	return async (collector, response) => {
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.DRINK);
		const reaction = collector.getFirstReaction();
		if (!reaction || reaction.reaction.type === ReactionCollectorRefuseReaction.name) {
			response.push(makePacket(CommandDrinkCancelDrink, {}));
			return;
		}
		const selected = reaction.reaction.data as ReactionCollectorDrinkReaction;
		const choice = choices.find(option => option.potionSlot.itemId === selected.potion.id && option.reaction.cure?.doses === selected.cure?.doses);
		if (!choice) {
			response.push(makePacket(CommandDrinkCancelDrink, {}));
			return;
		}
		await drinkPotionOfSlot(response, player, choice);
	};
}

async function buildDrinkReply(player: Player, context: PacketContext): Promise<CrowniclesPacket> {
	const potions = await getDrinkablePotions(player);
	if (potions.length === 0) {
		return makePacket(CommandDrinkNoAvailablePotion, {});
	}
	const choices = buildDrinkChoices(potions, player.getAffection());
	if (choices.length === 0) {
		return makePacket(CommandDrinkUselessRemedy, {});
	}
	return new ReactionCollectorInstance(
		new ReactionCollectorDrink(choices.map(choice => choice.reaction)),
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			reactionLimit: 1
		},
		getDrinkEndCallback(player, choices)
	)
		.block(player.keycloakId, BlockingConstants.REASONS.DRINK)
		.build();
}

export default class DrinkCommand {
	@commandRequires(CommandDrinkPacketReq, {
		action: BLOCKABLE_ACTIONS.DRINK,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: [WhereAllowed.CONTINENT]
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandDrinkPacketReq, context: PacketContext): Promise<void> {
		const rewards: CrowniclesPacket[] = [];
		const current = await PlayerCookingRecipe.collectFirstDoses(player.id, rewards) ?? player;
		response.push(await buildDrinkReply(current, context), ...rewards);
	}
}
