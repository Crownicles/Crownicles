import {
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";

export class ReactionCollectorFightPetReaction extends ReactionCollectorReaction {
	actionId!: string;
}

export class ReactionCollectorFightPetData extends ReactionCollectorMaskableChoicesData {
	petId!: number;

	isFemale!: boolean;
}

export type ReactionCollectorFightPetPacket = ReactionCollectorCreationPacket<
	ReactionCollectorFightPetData,
	ReactionCollectorFightPetReaction
>;

export class ReactionCollectorFightPet extends ReactionCollector {
	private readonly actions: ReactionCollectorFightPetReaction[];

	private readonly petId: number;

	private readonly isFemale: boolean;

	private readonly choicesMasked: boolean;

	constructor(petId: number, isFemale: boolean, actions: ReactionCollectorFightPetReaction[], choicesMasked = false) {
		super();
		this.petId = petId;
		this.isFemale = isFemale;
		this.actions = actions;
		this.choicesMasked = choicesMasked;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorFightPetPacket {
		const reactions = [];
		for (const action of this.actions) {
			reactions.push(this.buildReaction(ReactionCollectorFightPetReaction, action));
		}

		return {
			id,
			endTime,
			reactions,
			data: this.buildData(ReactionCollectorFightPetData, {
				petId: this.petId,
				isFemale: this.isFemale,
				...maskedChoicesData(this.choicesMasked)
			})
		};
	}
}
