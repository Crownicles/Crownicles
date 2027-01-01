import {
	CompletedMission, Mission, MissionReward, MissionTravel, MISSION_VARIANTS
} from "ws-packets/src/objects/Mission";
import { i18n } from "@/src/translations/i18n";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import { AppIcons } from "@/src/AppIcons";
import type { RowGain } from "@/src/design/Sections";
import { formatNumber } from "@/src/display/Amounts";
import { spokenAmount } from "@/src/display/Units";

const MILLISECONDS_PER_HOUR = 3_600_000;
const MINUTES_PER_HOUR = 60;

export function missionDate(timestamp: number): string {
	return new Intl.DateTimeFormat(i18n.language, {
		dateStyle: "short", timeStyle: "short"
	}).format(timestamp);
}

/** When a mission lapses: its year only when it is not this one, so that the line stays short. */
export function missionDeadline(timestamp: number, now: number): string {
	const sameYear = new Date(timestamp).getFullYear() === new Date(now).getFullYear();
	return i18n.t("app:missions.before", {
		day: new Intl.DateTimeFormat(i18n.language, {
			day: "2-digit", month: "2-digit", ...sameYear ? {} : { year: "numeric" }
		}).format(timestamp),
		time: new Intl.DateTimeFormat(i18n.language, { timeStyle: "short" }).format(timestamp)
	});
}

/** What a mission pays, in the order the game counts it, without what it does not. */
export function missionGains(reward: MissionReward | undefined): RowGain[] {
	if (!reward) {
		return [];
	}
	const amounts: [number | undefined, string][] = [
		[reward.gems, "gem"],
		[reward.points, "score"],
		[reward.experience, "xp"],
		[reward.money, "money"],
		[reward.tokens, "token"]
	];
	const gains = amounts.flatMap(([amount, unit]) => amount
		? [
			{
				emoji: AppIcons.getIcon(`unitValues.${unit}`), text: formatNumber(amount), spoken: spokenAmount(amount, unit)
			}
		]
		: []);
	if (reward.petRewardTypeId === undefined) {
		return gains;
	}
	const pet = i18n.t(`models:pets.${reward.petRewardTypeId}`, { context: "male" });
	return [
		...gains, {
			emoji: AppIcons.getIcon(`pets.${reward.petRewardTypeId}.emoteMale`), text: pet, spoken: pet
		}
	];
}

/** A day whole, without an hour: what holds from its first minute to its last. */
export function dayDate(timestamp: number): string {
	return new Intl.DateTimeFormat(i18n.language, { dateStyle: "short" }).format(timestamp);
}

function travelVariant(travel: MissionTravel, now: number): string {
	const deadline = travel.progress ? travel.progress.startTimestamp + travel.time * MILLISECONDS_PER_HOUR : 0;
	if (travel.progress && deadline > now) {
		return i18n.t("models:missionVariants.fromPlaceToPlace_secondPart", {
			place: i18n.t(`models:map_locations.${travel.progress.startMap === travel.fromMap ? travel.toMap : travel.fromMap}.name`),
			time: missionDate(deadline)
		});
	}
	return i18n.t("models:missionVariants.fromPlaceToPlace", {
		place1: i18n.t(`models:map_locations.${travel.fromMap}.name`),
		place2: i18n.t(`models:map_locations.${travel.toMap}.name`),
		time: travel.time,
		context: travel.orderMatter ? "order" : "noOrder"
	});
}

function missionVariant(mission: Mission, now: number): string {
	if (mission.travel) {
		return travelVariant(mission.travel, now);
	}
	switch (mission.missionId) {
		case MISSION_VARIANTS.CLASS_TIER: return String(mission.missionVariant + 1);
		case MISSION_VARIANTS.EXPEDITION_DURATION: return formatDurationMinutes(mission.missionVariant);
		case MISSION_VARIANTS.TRAVEL_DURATION: return formatDurationMinutes(mission.missionVariant * MINUTES_PER_HOUR);
		case MISSION_VARIANTS.EXPEDITION_RISK: return i18n.t("app:missions.risk", {
			icon: AppIcons.getIcon(`expedition.risk.${mission.riskCategory}`), risk: i18n.t(`commands:petExpedition.riskCategories.${mission.riskCategory}`)
		});
		case MISSION_VARIANTS.FIGHT_ATTACKS:
		case MISSION_VARIANTS.FINISH_WITH_ATTACK:
			return i18n.t(`models:missionVariants.${mission.missionId}`, {
				variant: mission.fightAction, count: mission.missionObjective
			});
		default: return i18n.t([`models:missionVariants.${mission.missionId}`, "models:missionVariants.default"], {
			variant: mission.missionVariant, mapType: mission.mapType
		});
	}
}

export function missionDescription(mission: Mission, now: number): string {
	return i18n.t(`models:missions.${mission.missionId}`, {
		count: mission.missionObjective, variantText: missionVariant(mission, now), context: "app"
	});
}

/** The same mission can be completed twice before it is claimed: each occurrence is numbered. */
export function missionRows(missions: readonly CompletedMission[]): {
	key: string; completed: CompletedMission;
}[] {
	const seen = new Map<string, number>();
	return missions.map(completed => {
		const {
			missionType, missionId, missionVariant, missionObjective
		} = completed.mission;
		const identity = `${missionType}:${missionId}:${missionVariant}:${missionObjective}`;
		const occurrence = (seen.get(identity) ?? 0) + 1;
		seen.set(identity, occurrence);
		return {
			key: `${identity}#${occurrence}`, completed
		};
	});
}

export function missionRewardTotal(missions: readonly CompletedMission[]): Required<Omit<MissionReward, "petRewardTypeId">> {
	return missions.reduce((total, { reward }) => ({
		points: total.points + reward.points,
		experience: total.experience + reward.experience,
		gems: total.gems + reward.gems,
		money: total.money + reward.money,
		tokens: total.tokens + (reward.tokens ?? 0)
	}), {
		points: 0, experience: 0, gems: 0, money: 0, tokens: 0
	});
}
