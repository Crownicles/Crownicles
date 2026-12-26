import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SmallEventPacket } from "./SmallEventPacket";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventCartPacket extends SmallEventPacket {
	isScam!: boolean;

	isDisplayed!: boolean;

	travelDone!: {
		isAccepted: boolean;
		hasEnoughMoney: boolean;
	};

	pointsWon!: number;

	/**
	 * What the ride cost, once it is done
	 */
	price?: number;

	/**
	 * Where the cart left the player, unless their affection keeps them from knowing it
	 */
	arrivalMapId?: number;
}
