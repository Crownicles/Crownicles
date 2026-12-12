import {
	ComponentInteraction,
	HomeFeatureHandler, HomeFeatureHandlerContext, HomeFeatureMenuOption
} from "./HomeMenuTypes";
import { CrowniclesNestedMenus } from "../../../../messages/CrowniclesNestedMenus";
import i18n from "../../../../translations/i18n";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import { ReactionCollectorHomeBedReaction } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";
import { GardenAccessMode } from "../../../../../../Lib/src/types/GardenAccessMode";

export class BedFeatureHandler implements HomeFeatureHandler {
	public readonly featureId = "bed";

	public isAvailable(ctx: HomeFeatureHandlerContext): boolean {
		// Bed regen is unavailable when /garden only looks at the garden (remote or out of action): the bed is not at hand.
		const accessMode = ctx.homeData.garden?.accessMode;
		return accessMode === undefined || accessMode === GardenAccessMode.FULL;
	}

	public getMenuOption(ctx: HomeFeatureHandlerContext): HomeFeatureMenuOption | null {
		return {
			label: i18n.t("commands:report.city.homes.bed.menuLabel", { lng: ctx.lng }),
			description: i18n.t("commands:report.city.homes.bed.menuDescription", {
				lng: ctx.lng,
				health: ctx.homeData.features.bedHealthRegeneration
			}),
			emoji: CrowniclesIcons.city.homeUpgrades.bed,
			value: this.featureId,
			buttonLabel: i18n.t("commands:report.city.homes.bed.buttonLabel", { lng: ctx.lng })
		};
	}

	public getDescriptionLines(ctx: HomeFeatureHandlerContext): string[] {
		return [
			i18n.t("commands:report.city.homes.bed.available", {
				lng: ctx.lng,
				health: ctx.homeData.features.bedHealthRegeneration
			})
		];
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
		return i18n.t("commands:report.city.homes.bed.available", {
			lng: ctx.lng,
			health: ctx.homeData.features.bedHealthRegeneration
		});
	}
}
