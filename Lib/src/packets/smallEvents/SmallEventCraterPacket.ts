import { SmallEventPacket } from "./SmallEventPacket";
import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import {
	SkyCraterLoot, SkyReward, SkyRoad
} from "../../types/SkyEvent";

/**
 * The player finds the crater of a fireball on their road
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventCraterPacket extends SmallEventPacket {
	road!: SkyRoad;

	loot!: SkyCraterLoot;

	/** Reward of the steps of the sky notebook the crater completed */
	questReward?: SkyReward;
}
