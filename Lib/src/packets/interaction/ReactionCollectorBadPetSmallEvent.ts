import {
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";

/**
 * Single reaction class for all bad pet actions, identified by an id field.
 * Following the same pattern as ReactionCollectorWitchReaction.
 */
export class ReactionCollectorBadPetReaction extends ReactionCollectorReaction {
	id!: string;
}

export class ReactionCollectorBadPetSmallEventData extends ReactionCollectorMaskableChoicesData {
	petId!: number;

	sex!: string;

	petNickname?: string;
}

/**
 * The pet of the player the bad pet small event threatens
 */
export type BadPetSmallEventPet = Pick<ReactionCollectorBadPetSmallEventData, "petId" | "sex" | "petNickname">;

export type ReactionCollectorBadPetSmallEventPacket = ReactionCollectorCreationPacket<
	ReactionCollectorBadPetSmallEventData,
	ReactionCollectorBadPetReaction
>;

export class ReactionCollectorBadPetSmallEvent extends ReactionCollector {
	private readonly reactions: ReactionCollectorBadPetReaction[];

	private readonly pet: BadPetSmallEventPet;

	private readonly choicesMasked: boolean;

	constructor(pet: BadPetSmallEventPet, reactions: ReactionCollectorBadPetReaction[], choicesMasked = false) {
		super();
		this.pet = pet;
		this.reactions = reactions;
		this.choicesMasked = choicesMasked;
	}

	/**
	 * Create the packet data for the bad pet reaction collector
	 * @param id - Collector identifier
	 * @param endTime - Timestamp when the collector expires
	 * @returns The reaction collector creation packet
	 */
	creationPacket(id: string, endTime: number): ReactionCollectorBadPetSmallEventPacket {
		return {
			id,
			endTime,
			reactions: this.reactions.map(reaction => this.buildReaction(ReactionCollectorBadPetReaction, reaction)),
			data: this.buildData(ReactionCollectorBadPetSmallEventData, {
				...this.pet,
				...maskedChoicesData(this.choicesMasked)
			})
		};
	}
}
