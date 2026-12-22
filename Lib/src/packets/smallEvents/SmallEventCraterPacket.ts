import { SmallEventPacket } from "./SmallEventPacket";
import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import {
	SkyCraterLoot, SkyFireball, SkyReward
} from "../../types/SkyEvent";

/**
 * The player finds the crater of a fireball on their road
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventCraterPacket extends SmallEventPacket {
	fireball!: SkyFireball;

	loot!: SkyCraterLoot;

	/** Reward of the steps of the sky notebook the crater completed */
	questReward?: SkyReward;
}
