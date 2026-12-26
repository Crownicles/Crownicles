import { FromServerPacket } from "../FromServerPacket";
import { Item } from "../../objects/Item";

export class SellRes extends FromServerPacket {
	public static readonly wireName = "SellRes";

	item!: Item;

	price!: number;

	/** Part of the money the blessing of the kingdom added. */
	moneyBlessingBonus?: number;
}

export class SellNoItemRes extends FromServerPacket {
	public static readonly wireName = "SellNoItemRes";
}

export class SellCancelRes extends FromServerPacket {
	public static readonly wireName = "SellCancelRes";
}
