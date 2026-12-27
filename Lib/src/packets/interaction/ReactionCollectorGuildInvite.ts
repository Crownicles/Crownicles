import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket.js";

export class ReactionCollectorGuildInviteData extends ReactionCollectorData {
	guildName!: string;

	invitedPlayerKeycloakId!: string;

	guildLevel?: number;

	inviterKeycloakId?: string;
}

/** Who invites, and into what guild: the invited player has only that to decide on */
type InvitationOrigin = {
	guildLevel: number; inviterKeycloakId: string;
};

export type ReactionCollectorGuildInvitePacket = AcceptRefusePacket<ReactionCollectorGuildInviteData>;

export class ReactionCollectorGuildInvite extends ReactionCollector {
	private readonly guildName: string;

	private readonly invitedKeycloakId: string;

	private readonly origin: InvitationOrigin | undefined;

	constructor(guildName: string, invitedId: string, origin?: InvitationOrigin) {
		super();
		this.origin = origin;
		this.guildName = guildName;
		this.invitedKeycloakId = invitedId;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorGuildInvitePacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorGuildInviteData, {
				invitedPlayerKeycloakId: this.invitedKeycloakId,
				guildName: this.guildName,
				...this.origin
			})

		};
	}
}
