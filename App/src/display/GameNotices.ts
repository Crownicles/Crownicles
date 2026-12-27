import {
	GAME_NOTICES, GameNotice, RECEIVED_PET_PLACES, ReceivedPetPlace
} from "ws-packets/src/fromServer/common/GameNoticeRes";
import { AppIcons } from "@/src/AppIcons";
import { formatMoney } from "@/src/display/Amounts";
import { plainStory } from "@/src/display/Markdown";
import { joinLines } from "@/src/display/Paragraphs";
import { petShortField } from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";

export type NoticeText = {
	icon: string; title: string; subtitle: string;
};

type FoodNotice = Extract<GameNotice, { food: string }>;
type NoticeOf<Type extends GameNotice["type"]> = Extract<GameNotice, { type: Type }>;

const RECEIVED_PET_STORIES: Record<ReceivedPetPlace, string> = {
	[RECEIVED_PET_PLACES.PLAYER]: "models:petReceived.genericGivePlayer",
	[RECEIVED_PET_PLACES.SHELTER]: "models:petReceived.genericGiveGuild",
	[RECEIVED_PET_PLACES.NOWHERE]: "models:petReceived.genericGiveNoSlot"
};

function foodName(notice: FoodNotice): string {
	return i18n.t(`models:foods.${notice.food}`, { count: notice.quantity });
}

function islandLoss({
	moneyLost, guildPointsLost
}: NoticeOf<typeof GAME_NOTICES.ISLAND_FAINTED>): string {
	return i18n.t(guildPointsLost > 0 ? "app:notices.islandFaintedGuildLoss" : "app:notices.islandFaintedLoss", {
		money: formatMoney(moneyLost), points: guildPointsLost
	});
}

/** The whole of what Discord tells: the faint, its cost, then the boat back to the continent. */
export function islandFaintStory({
	moneyLost, guildPointsLost
}: NoticeOf<typeof GAME_NOTICES.ISLAND_FAINTED>): string {
	return [
		i18n.t("models:players.leavePVEIslandDescStart", { moneyLost }),
		guildPointsLost > 0 ? i18n.t("models:players.leavePVEIslandMalusGuildPoints", { guildPointsLost }) : "",
		i18n.t("models:players.leavePVEIslandDescEnd")
	].join("");
}

function noticeWords(notice: GameNotice): NoticeText {
	switch (notice.type) {
		case GAME_NOTICES.PET_RECEIVED:
			return {
				icon: AppIcons.getIcon("notifications.types.petExpedition"),
				title: i18n.t("app:notices.petReceived"),
				subtitle: joinLines([
					i18n.t(RECEIVED_PET_STORIES[notice.place], {
						pet: petShortField({
							typeId: notice.petTypeId, sex: notice.petSex
						})
					}),
					notice.iridescent && notice.place !== RECEIVED_PET_PLACES.NOWHERE && i18n.t("models:petReceived.iridescent", { context: notice.petSex })
				])
			};
		case GAME_NOTICES.GUILD_LEVEL_UP:
			return {
				icon: AppIcons.getIcon("unitValues.xp"),
				title: i18n.t("app:notices.guildLevelUp"),
				subtitle: i18n.t("models:guilds.levelUpDesc", {
					guild: notice.guildName, level: notice.level
				})
			};
		case GAME_NOTICES.MISSIONS_EXPIRED:
			return {
				icon: AppIcons.getIcon("missions.expired"), title: i18n.t("app:notices.missionsExpired", { count: notice.count }), subtitle: i18n.t("app:notices.missionsExpiredHint")
			};
		case GAME_NOTICES.ISLAND_FAINTED:
			return {
				icon: AppIcons.getIcon("effects.confounded"), title: i18n.t("app:notices.islandFainted"), subtitle: islandLoss(notice)
			};
		case GAME_NOTICES.GUILD_FOOD_RECEIVED:
			return {
				icon: AppIcons.getIcon(`foods.${notice.food}`),
				title: i18n.t("notifications:guildFood.receivedFoodTitle"),
				subtitle: i18n.t("notifications:guildFood.receivedFoodDescription", {
					amount: notice.quantity, foodId: notice.food, foodName: foodName(notice)
				})
			};
		default:
			return {
				icon: AppIcons.getIcon(`foods.${notice.food}`),
				title: i18n.t("app:notices.guildFoodLost"),
				subtitle: i18n.t("error:guildFoodStorageFull", {
					quantity: notice.quantity, food: foodName(notice)
				})
			};
	}
}

export function noticeText(notice: GameNotice): NoticeText {
	const words = noticeWords(notice);
	return {
		...words, subtitle: plainStory(words.subtitle)
	};
}
