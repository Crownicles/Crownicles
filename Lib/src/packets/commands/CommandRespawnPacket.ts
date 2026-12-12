import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandRespawnPacketReq extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandRespawnPacketRes extends CrowniclesPacket {
	lostScore!: number;

	// Health of the player once back to life
	health!: number;

	maxHealth!: number;

	// Repair bill of the equipment, paid with the money carried, the rest added to the debt at the notary
	repairBill!: number;

	paidMoney!: number;

	debtAdded!: number;

	// Part of the bill above the debt cap, erased
	debtErased!: number;

	// Total debt owed at the notary
	debt!: number;

	// Alteration of the lethal outcome, given back with its duration in minutes
	alteration?: {
		effectId: string;
		duration: number;
	};
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandRespawnErrorAlreadyAlive extends CrowniclesPacket {
}
