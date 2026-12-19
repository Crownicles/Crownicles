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

/**
 * The sleep a tired player catches up in the bed during the cooldown of the beds, undefined for a normal night
 */
function getCatchUpSleepMinutes(ctx: HomeFeatureHandlerContext): number | undefined {
	return (ctx.packet.data.data as ReactionCollectorCityData).catchUpSleepMinutes;
}

/**
 * What the bed gives now: its health, or only the sleep a tired player catches up
 */
function bedAvailability(ctx: HomeFeatureHandlerContext): string {
	const catchUpSleepMinutes = getCatchUpSleepMinutes(ctx);
	if (catchUpSleepMinutes) {
		return i18n.t("commands:report.city.homes.bed.catchUpAvailable", {
			lng: ctx.lng,
			time: i18n.formatDuration(catchUpSleepMinutes, ctx.lng)
		});
	}
	return i18n.t("commands:report.city.homes.bed.available", {
		lng: ctx.lng,
		health: ctx.homeData.features.bedHealthRegeneration
	});
}

export class BedFeatureHandler implements HomeFeatureHandler {
	public readonly featureId = "bed";

	public isAvailable(ctx: HomeFeatureHandlerContext): boolean {
		// Bed regen is unavailable when /garden only looks at the garden (remote or out of action): the bed is not at hand.
		const accessMode = ctx.homeData.garden?.accessMode;
		return accessMode === undefined || accessMode === GardenAccessMode.FULL;
	}

	public getMenuOption(ctx: HomeFeatureHandlerContext): HomeFeatureMenuOption | null {
		const catchUpSleepMinutes = getCatchUpSleepMinutes(ctx);
		return {
			label: i18n.t("commands:report.city.homes.bed.menuLabel", { lng: ctx.lng }),
			description: catchUpSleepMinutes
				? i18n.t("commands:report.city.homes.bed.catchUpMenuDescription", {
					lng: ctx.lng,
					time: i18n.formatDuration(catchUpSleepMinutes, ctx.lng)
				})
				: i18n.t("commands:report.city.homes.bed.menuDescription", {
					lng: ctx.lng,
					health: ctx.homeData.features.bedHealthRegeneration
				}),
			emoji: CrowniclesIcons.city.homeUpgrades.bed,
			value: this.featureId,
			buttonLabel: i18n.t("commands:report.city.homes.bed.buttonLabel", { lng: ctx.lng })
		};
	}

	public getDescriptionLines(ctx: HomeFeatureHandlerContext): string[] {
		return [bedAvailability(ctx)];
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
		return bedAvailability(ctx);
	}
}
