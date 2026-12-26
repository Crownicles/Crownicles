import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player from "../../core/database/game/models/Player";
import {
	CommandGuildShelterNoPetErrorPacket,
	CommandGuildShelterPacketReq, CommandGuildShelterPacketRes
} from "../../../../Lib/src/packets/commands/CommandGuildShelterPacket";
import { GuildPets } from "../../core/database/game/models/GuildPet";
import { PetEntities } from "../../core/database/game/models/PetEntity";
import { Guilds } from "../../core/database/game/models/Guild";
import { getShelterReleaseTerms } from "../../core/utils/PetFreeUtils";
import { GuildDomainConstants } from "../../../../Lib/src/constants/GuildDomainConstants";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

export default class GuildShelterCommand {
	@commandRequires(CommandGuildShelterPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		guildNeeded: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player): Promise<void> {
		const guild = (await Guilds.getById(player.guildId))!;
		const pets = await GuildPets.getOfGuild(player.guildId!);

		if (pets.length === 0) {
			response.push(makePacket(CommandGuildShelterNoPetErrorPacket, {}));
			return;
		}

		const petEntities = [];
		for (const pet of pets) {
			petEntities.push((await PetEntities.getById(pet.petEntityId))!);
		}

		response.push(makePacket(CommandGuildShelterPacketRes, {
			pets: petEntities.map(pet => pet.asOwnedPet()),
			guildName: guild.name,
			maxCount: GuildDomainConstants.getShelterSlots(guild.shelterLevel),
			releaseTerms: getShelterReleaseTerms(player, guild, petEntities)
		}));
	}
}
