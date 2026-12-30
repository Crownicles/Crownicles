import {
	ComponentInteraction,
	HomeFeatureHandler, HomeFeatureHandlerContext, HomeFeatureMenuOption
} from "./HomeMenuTypes";
import { CrowniclesNestedMenus } from "../../../../messages/CrowniclesNestedMenus";
import i18n from "../../../../translations/i18n";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import {
	ReactionCollectorCityData, ReactionCollectorHomeBedReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";
import { GardenAccessMode } from "../../../../../../Lib/src/types/GardenAccessMode";
import { ALTERATION_REMEDIES } from "../../../../../../Lib/src/constants/AlterationConstants";
import { printTimeBeforeDate } from "../../../../../../Lib/src/utils/TimeUtils";
import { Language } from "../../../../../../Lib/src/Language";
import { formatCityRemedy } from "../../../../utils/AlterationDisplayUtils";
import { StringUtils } from "../../../../utils/StringUtils";
import { HomeMenuIds } from "./HomeMenuConstants";

type BedOffer = Pick<HomeFeatureMenuOption, "disabled"> & { description: string };

function isHealthFull(health: ReactionCollectorCityData["health"]): boolean {
	return health !== undefined && health.current >= health.max;
}

/**
 * Whether sleeping gives nothing back to the player, neither health nor sleep to catch up on
 */
function hasNothingToRecover(data: ReactionCollectorCityData): boolean {
	return data.homeBedHealthGain === 0 && !data.catchUpSleepMinutes;
}

function formatBedRecovery(data: ReactionCollectorCityData, home: HomeFeatureHandlerContext["homeData"], lng: Language): string {
	return data.catchUpSleepMinutes
		? i18n.t("commands:report.city.homes.bed.catchUpMenuDescription", {
			lng, time: i18n.formatDuration(data.catchUpSleepMinutes, lng)
		})
		: i18n.t("commands:report.city.homes.bed.menuDescription", {
			lng, health: data.homeBedHealthGain ?? home.features.bedHealthRegeneration
		});
}

export function homeBedOffer(data: ReactionCollectorCityData, home: HomeFeatureHandlerContext["homeData"], lng: Language): BedOffer {
	const cure = formatCityRemedy(data.affectionSheet, ALTERATION_REMEDIES.BED, lng);
	if (data.nextBedAvailableAt) {
		return {
			description: i18n.t("commands:report.city.heal.availableAt", {
				lng, time: printTimeBeforeDate(data.nextBedAvailableAt)
			}),
			disabled: true
		};
	}
	if (!cure && isHealthFull(data.health)) {
		return {
			description: i18n.t("commands:report.city.homes.bed.alreadyFull", { lng }),
			disabled: true
		};
	}
	if (cure && hasNothingToRecover(data)) {
		return { description: cure };
	}
	return { description: StringUtils.joinLines([formatBedRecovery(data, home, lng), cure]) };
}

export class BedFeatureHandler implements HomeFeatureHandler {
	public readonly featureId = HomeMenuIds.FEATURE_BED;

	public isAvailable(ctx: HomeFeatureHandlerContext): boolean {
		// Bed regen is unavailable when /garden only looks at the garden (remote or out of action): the bed is not at hand.
		const accessMode = ctx.homeData.garden?.accessMode;
		return accessMode === undefined || accessMode === GardenAccessMode.FULL;
	}

	public getMenuOption(ctx: HomeFeatureHandlerContext): HomeFeatureMenuOption | null {
		if (!this.isAvailable(ctx)) {
			return null;
		}
		return {
			label: i18n.t("commands:report.city.homes.bed.menuLabel", { lng: ctx.lng }),
			...homeBedOffer(ctx.packet.data.data as ReactionCollectorCityData, ctx.homeData, ctx.lng),
			emoji: CrowniclesIcons.city.homeUpgrades.bed,
			value: this.featureId,
			buttonLabel: i18n.t("commands:report.city.homes.bed.buttonLabel", { lng: ctx.lng })
		};
	}

	public async handleFeatureSelection(
		ctx: HomeFeatureHandlerContext,
		componentInteraction: ComponentInteraction,
		_nestedMenus: CrowniclesNestedMenus
	): Promise<void> {
		await DiscordCollectorUtils.deferReply(componentInteraction);
		const reactionIndex = ctx.packet.reactions.findIndex(
			reaction => reaction.type === ReactionCollectorHomeBedReaction.name
		);
		if (reactionIndex !== -1) {
			DiscordCollectorUtils.sendReaction(ctx.packet, ctx.context, ctx.context.keycloakId!, componentInteraction, reactionIndex);
		}
	}

	public handleSubMenuSelection(
		_ctx: HomeFeatureHandlerContext,
		_selectedValue: string,
		_componentInteraction: ComponentInteraction,
		_nestedMenus: CrowniclesNestedMenus
	): Promise<boolean> {
		return Promise.resolve(false); // No sub-menu
	}

	public addSubMenuContainerContent(): void {
		// No sub-menu - bed uses handleFeatureSelection directly
	}

	public getSubMenuTitle(ctx: HomeFeatureHandlerContext): string {
		return i18n.t("commands:report.city.homes.bed.menuLabel", { lng: ctx.lng });
	}

	public getSubMenuDescription(ctx: HomeFeatureHandlerContext): string {
		return homeBedOffer(ctx.packet.data.data as ReactionCollectorCityData, ctx.homeData, ctx.lng).description;
	}
}
