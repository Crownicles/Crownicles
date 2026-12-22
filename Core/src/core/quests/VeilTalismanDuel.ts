import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ARENA_VETERAN_DUEL_OUTCOMES, ARENA_VETERAN_INTERACTIONS, ArenaVeteranDuelOutcome, SmallEventArenaVeteranDuelPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import { ReactionCollectorArenaVeteranDuel } from "../../../../Lib/src/packets/interaction/ReactionCollectorArenaVeteranDuel";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { VeilTalismanConstants } from "../../../../Lib/src/constants/VeilTalismanConstants";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { bufferUntilCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import { SmallEventExecutionContext } from "../../data/SmallEvent";
import {
	Monster, MonsterDataController
} from "../../data/Monster";
import { ClassDataController } from "../../data/Class";
import {
	getEventFightFleeingAffection, getFightAffection, resolveFighterAffection
} from "../alterations/AffectionFight";
import {
	Player, Players
} from "../database/game/models/Player";
import { PlayerActiveObjects } from "../database/game/models/PlayerActiveObjects";
import { PlayerTalismansManager } from "../database/game/models/PlayerTalismans";
import { FightController } from "../fights/FightController";
import { FightOvertimeBehavior } from "../fights/FightOvertimeBehavior";
import { RivalFighter } from "../fights/fighter/RivalFighter";
import { PlayerFighter } from "../fights/fighter/PlayerFighter";
import { BlockingUtils } from "../utils/BlockingUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";
import { getCurrentVeilStep } from "./VeilTalismanQuest";
import { completeVeilStepUnderLock } from "./VeilTalismanSteps";

/**
 * State of Brann the day he lost his title, which the rival imposes on the player
 */
const DUEL_AFFECTION = Effect.INJURED;

/**
 * Affections the player already has a wound with: the rival has no need to give them one
 */
const WOUNDS: readonly Effect[] = [
	Effect.HURT,
	Effect.INJURED,
	Effect.INFECTED_WOUND
];

type DuelObstacle = typeof ARENA_VETERAN_INTERACTIONS.DUEL_FEAR | typeof ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED;

/**
 * What keeps the player from fighting the duel now, null when nothing does
 */
export function getDuelObstacle(player: Player, playerActiveObjects: PlayerActiveObjects): DuelObstacle | null {
	if (getEventFightFleeingAffection(player)) {
		return ARENA_VETERAN_INTERACTIONS.DUEL_FEAR;
	}
	return player.hasEnoughEnergyToFight(playerActiveObjects) ? null : ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED;
}

function isWounded(player: Player): boolean {
	const affection = getFightAffection(player, FightConstants.FIGHT_ROLES.ATTACKER);
	return affection !== null && WOUNDS.includes(affection);
}

function pushOutcome(response: CrowniclesPacket[], outcome: ArenaVeteranDuelOutcome): void {
	response.push(makePacket(SmallEventArenaVeteranDuelPacket, { outcome }));
}

function getRival(): Monster {
	const rival = MonsterDataController.instance.getById(VeilTalismanConstants.RIVAL_MONSTER_ID);
	if (!rival) {
		throw new Error(`Unknown monster ${VeilTalismanConstants.RIVAL_MONSTER_ID}: the duel of the veil talisman cannot be fought`);
	}
	return rival;
}

/**
 * The victory completes the last step, which gives the talisman. A defeat only costs the energy of the fight
 */
export async function endDuel(player: Player, won: boolean, response: CrowniclesPacket[]): Promise<void> {
	if (!won) {
		pushOutcome(response, ARENA_VETERAN_DUEL_OUTCOMES.LOST);
		return;
	}
	await withLockedPlayerAndMissionsSafe(player, "veil talisman duel", lockedPlayer => bufferUntilCommit(response, async packets => {
		const talismans = await PlayerTalismansManager.getOfPlayer(lockedPlayer.id);
		if (getCurrentVeilStep(talismans) !== "duel") {
			return;
		}
		pushOutcome(packets, ARENA_VETERAN_DUEL_OUTCOMES.WON);
		await completeVeilStepUnderLock(lockedPlayer, talismans, packets);
	}));
}

/**
 * The player fights with the energy they have left, in the state Brann was in when he lost his title
 */
async function prepareDuel(player: Player, rivalLevel: number, context: PacketContext): Promise<FightController> {
	const playerClass = ClassDataController.instance.getById(player.class);
	if (!playerClass) {
		throw new Error(`Unknown class ${player.class}: the duel of the veil talisman cannot be fought`);
	}
	const playerFighter = new PlayerFighter(player, playerClass, { imposedAffection: DUEL_AFFECTION });
	await playerFighter.loadStats(true);
	const fight = new FightController(
		{
			fighter1: playerFighter,
			fighter2: new RivalFighter(rivalLevel, getRival())
		},
		{
			overtimeBehavior: FightOvertimeBehavior.INCREASE_DAMAGE_PVE,
			context
		}
	);
	fight.setEndCallback(async (endedFight, endFightResponse) => {
		await endDuel(player, endedFight.isADraw() || endedFight.getWinnerFighter() instanceof PlayerFighter, endFightResponse);
	});
	return fight;
}

/**
 * Brann offers the player to face his rival
 * @param player
 * @param execution
 * @param rivalIntroduced - Whether the player already met Brann since the duel is due
 */
export function offerDuel(player: Player, {
	response, context, playerActiveObjects
}: SmallEventExecutionContext, rivalIntroduced: boolean): void {
	const rivalLevel = player.level;
	const collector = new ReactionCollectorArenaVeteranDuel({
		monsterId: getRival().id,
		monsterLevel: rivalLevel,
		energy: {
			current: player.getCumulativeEnergy(playerActiveObjects),
			max: player.getMaxCumulativeEnergy(playerActiveObjects)
		},
		affection: resolveFighterAffection(DUEL_AFFECTION, null),
		rivalIntroduced,
		alreadyWounded: isWounded(player)
	});

	const unblock = (): void => BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.ARENA_VETERAN_SMALL_EVENT);
	const endCallback: EndCallback = async (endedCollector, endResponse) => {
		if (endedCollector.getFirstReaction()?.reaction.type !== ReactionCollectorAcceptReaction.name) {
			unblock();
			pushOutcome(endResponse, ARENA_VETERAN_DUEL_OUTCOMES.REFUSED);
			return;
		}

		// The player stays blocked while the fight is prepared: it then blocks them itself
		let duel: FightController;
		try {
			duel = await prepareDuel(await Players.getById(player.id), rivalLevel, context);
		}
		finally {
			unblock();
		}
		await duel.startFight(endResponse);
	};

	response.push(new ReactionCollectorInstance(
		collector,
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			reactionLimit: 1
		},
		endCallback
	)
		.block(player.keycloakId, BlockingConstants.REASONS.ARENA_VETERAN_SMALL_EVENT)
		.build());
}
