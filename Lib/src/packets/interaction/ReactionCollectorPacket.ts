import {
	CrowniclesPacket, PacketDirection, PacketLike, sendablePacket
} from "../CrowniclesPacket";
import type { Scenery } from "../../types/Biome";
import type { ShownGear } from "../../types/ShownGear";

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class ReactionCollectorReactPacket extends CrowniclesPacket {
	id!: string;

	keycloakId!: string;

	reactionIndex!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class ReactionCollectorEnded extends CrowniclesPacket {

}

export abstract class ReactionCollectorReaction {

}

export abstract class ReactionCollectorData {

}

/**
 * Data of a collector whose choices an affection of the player can mask: the front-end hides their labels and keeps their emojis
 */
export abstract class ReactionCollectorMaskableChoicesData extends ReactionCollectorData {
	choicesMasked?: boolean;
}

/**
 * The masked choices flag of the data of a collector, omitted when the choices are readable
 * @param choicesMasked
 */
export function maskedChoicesData(choicesMasked: boolean): Pick<ReactionCollectorMaskableChoicesData, "choicesMasked"> {
	return choicesMasked ? { choicesMasked } : {};
}

export class ReactionCollectorAcceptReaction extends ReactionCollectorReaction {

}

export class ReactionCollectorRefuseReaction extends ReactionCollectorReaction {

}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class ReactionCollectorCreationPacket<
	TData extends ReactionCollectorData = ReactionCollectorData,
	TReaction extends ReactionCollectorReaction = ReactionCollectorReaction
> extends CrowniclesPacket {
	id!: string;

	data!: {
		type: string;
		data: TData;
	};

	reactions!: {
		type: string;
		data: TReaction;
	}[];

	endTime!: number;

	mainPacket?: boolean = true;

	/**
	 * Sceneries around the player when the collector belongs to a small event, see `SmallEventPacket`
	 */
	sceneries?: readonly Scenery[];

	/**
	 * Equipment of the player when the collector belongs to a small event, see `SmallEventPacket`
	 */
	gear?: ShownGear;
}

export abstract class ReactionCollector {
	buildData<T extends ReactionCollectorData>(Packet: PacketLike<T>, { ...args }: T): {
		type: string;
		data: T;
	} {
		const instance = new Packet();
		Object.assign(instance, args);
		return {
			type: instance.constructor.name,
			data: instance
		};
	}

	buildReaction<T extends ReactionCollectorReaction>(Packet: PacketLike<T>, { ...args }: T): {
		type: string;
		data: T;
	} {
		const instance = new Packet();
		Object.assign(instance, args);
		return {
			type: instance.constructor.name,
			data: instance
		};
	}

	abstract creationPacket(id: string, endTime: number, mainPacket: boolean): ReactionCollectorCreationPacket;
}

export type AcceptRefuseReaction = ReactionCollectorAcceptReaction | ReactionCollectorRefuseReaction;

export type AcceptRefusePacket<TData extends ReactionCollectorData> = ReactionCollectorCreationPacket<TData, AcceptRefuseReaction>;
