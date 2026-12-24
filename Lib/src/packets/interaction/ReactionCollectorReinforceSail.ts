import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import { SailDamage } from "../../constants/SailConstants";
import { MaterialQuantity } from "../../types/MaterialQuantity";

export class ReactionCollectorReinforceSailData extends ReactionCollectorData {
	damage!: SailDamage;

	materials!: MaterialQuantity[];
}

export type ReactionCollectorReinforceSailPacket = AcceptRefusePacket<ReactionCollectorReinforceSailData>;

export class ReactionCollectorReinforceSail extends ReactionCollector {
	private readonly damage: SailDamage;

	private readonly materials: MaterialQuantity[];

	constructor(damage: SailDamage, materials: MaterialQuantity[]) {
		super();
		this.damage = damage;
		this.materials = materials;
	}

	creationPacket(id: string, endTime: number, mainPacket: boolean): ReactionCollectorReinforceSailPacket {
		return {
			id,
			endTime,
			mainPacket,
			data: this.buildData(ReactionCollectorReinforceSailData, {
				damage: this.damage,
				materials: this.materials
			}),
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			]
		};
	}
}
