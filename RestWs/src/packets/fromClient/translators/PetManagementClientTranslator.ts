import { fromClientTranslator } from "../FromClientTranslator";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandPetTransferPacketReq } from "../../../../../Lib/src/packets/commands/CommandPetTransferPacket";
import { CommandPetFreePacketReq } from "../../../../../Lib/src/packets/commands/CommandPetFreePacket";
import { CommandPetSellPacketReq } from "../../../../../Lib/src/packets/commands/CommandPetSellPacket";
import { CommandGuildShelterPacketReq } from "../../../../../Lib/src/packets/commands/CommandGuildShelterPacket";
import {
	PetTransferReq, PetFreeReq, PetSellReq, PetSellToPlayerReq, GuildShelterReq
} from "../../../../../WsPackets/src/fromClient/PetManagementReq";
import { InvalidClientPacketError } from "../InvalidClientPacketError";
import { referencedKeycloakId } from "../../../services/PlayerReference";

function validatePrice(price: number): void {
	if (!Number.isSafeInteger(price)) {
		throw new InvalidClientPacketError("Invalid pet sale request");
	}
}

export default class PetManagementClientTranslator {
	@fromClientTranslator(PetSellReq)
	public static sell(_context: PacketContext, packet: PetSellReq): Promise<CommandPetSellPacketReq> {
		if (!Number.isSafeInteger(packet.rank) || packet.rank < 1) {
			throw new InvalidClientPacketError("Invalid pet sale request");
		}
		validatePrice(packet.price);
		return asyncMakePacket(CommandPetSellPacketReq, {
			price: packet.price, askedPlayer: { rank: packet.rank }
		});
	}

	@fromClientTranslator(PetSellToPlayerReq)
	public static sellToPlayer(_context: PacketContext, packet: PetSellToPlayerReq): Promise<CommandPetSellPacketReq> {
		validatePrice(packet.price);
		return asyncMakePacket(CommandPetSellPacketReq, {
			price: packet.price, askedPlayer: { keycloakId: referencedKeycloakId(packet.playerRef) }
		});
	}

	@fromClientTranslator(PetTransferReq)
	public static transfer(_context: PacketContext, _packet: PetTransferReq): Promise<CommandPetTransferPacketReq> {
		return asyncMakePacket(CommandPetTransferPacketReq, {});
	}

	@fromClientTranslator(PetFreeReq)
	public static free(context: PacketContext, _packet: PetFreeReq): Promise<CommandPetFreePacketReq> {
		return asyncMakePacket(CommandPetFreePacketReq, { keycloakId: context.keycloakId! });
	}

	@fromClientTranslator(GuildShelterReq)
	public static shelter(_context: PacketContext, _packet: GuildShelterReq): Promise<CommandGuildShelterPacketReq> {
		return asyncMakePacket(CommandGuildShelterPacketReq, {});
	}
}
