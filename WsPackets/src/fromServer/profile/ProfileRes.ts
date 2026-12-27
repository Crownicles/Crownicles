import { FromServerPacket } from "../FromServerPacket";
import { PetSex } from "../../objects/OwnedPet";
import { ValueAndMax } from "../../objects/ValueAndMax";
import { AffectionTrigger } from "../../objects/Affection";

type Breath = {
	base: number;

	max: number;

	regen: number;
};

type Stats = {
	energy: ValueAndMax;

	attack: number;

	defense: number;

	speed: number;

	breath: Breath;
};

type Missions = {
	gems: number;

	campaignProgression: number;
};

type Rank = {
	unranked: boolean;

	rank: number;

	numberOfPlayers: number;

	score: number;
};

type Effect = {
	healed: boolean;

	timeLeft: number;

	effect: string;

	hasTimeDisplay: boolean;
};

type Affection = {
	id: string;

	timeLeft: number;

	pendingTrigger?: AffectionTrigger;
};

type Rest = {

	/** The health they would come back with now. */
	health: number;

	/** When it will be whole. */
	fullRecoveryAt: number;
};

type Pet = {
	typeId: number;

	sex: PetSex;

	rarity: number;

	nickname: string;

	iridescent?: boolean;
};

type FightRanking = {
	glory: number;

	gloryRank: number;

	numberOfFighters: number;

	league: number;
};

type Cooking = {
	level: number;

	grade: string;

	experience: ValueAndMax;
};

export class ProfileRes extends FromServerPacket {
	public static readonly wireName = "ProfileRes";

	badges!: string[];

	stats?: Stats;

	missions!: Missions;

	rank!: Rank;

	effect!: Effect;

	/** The affection of the player, lived alongside `effect` which is then an activity. */
	affection?: Affection;

	/** How far a dead player has rested. Absent for a player alive, and from older servers. */
	rest?: Rest;

	classId?: number;

	fightRanking?: FightRanking;

	guild?: string;

	destinationId?: number;

	mapTypeId?: string;

	/** Several map types exist both on the continent and on the PvE island. */
	isOnPveIsland?: boolean;

	pet?: Pet;

	color?: string;

	level!: number;

	health!: ValueAndMax;

	experience!: ValueAndMax;

	money!: number;

	/** Debt owed at the notary since a death, present while it is not repaid. */
	debt?: number;

	tokens?: ValueAndMax;

	/** The king's challenge tier reached this week, 0 before the first one. */
	kingChallengeTier!: number;

	cooking?: Cooking;

	pseudo!: string;
}
