import { FromServerPacket } from "../FromServerPacket";

export class BlessingRes extends FromServerPacket {
	public static readonly wireName = "BlessingRes";

	public activeBlessingType!: number;

	public blessingEndAt?: number;

	public poolAmount!: number;

	public poolThreshold!: number;

	public lastTriggeredBy?: string;

	/** A star passing close to the Earth filled the pool by itself: no player is to thank. */
	public triggeredBySky?: boolean;

	public topContributor?: string;

	public topContributorAmount?: number;

	public totalContributors!: number;

	public poolExpiresAt!: number;
}
