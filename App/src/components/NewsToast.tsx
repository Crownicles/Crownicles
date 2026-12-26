import { ReactNode } from "react";
import {
	Href, useRouter
} from "expo-router";
import {
	AFFECTION_NEWS, AffectionNews
} from "ws-packets/src/fromServer/character/AffectionRes";
import { QuestUpdatedRes } from "ws-packets/src/fromServer/missions/QuestUpdatedRes";
import {
	QUEST_UPDATE_KINDS, QuestUpdateKind
} from "ws-packets/src/objects/Quest";
import { ALTERATION_END_CAUSES } from "ws-packets/src/objects/Affection";
import { AppIcons } from "@/src/AppIcons";
import { useAnnouncementTurn } from "@/src/components/useToastTurn";
import {
	Toast, ToastValue
} from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	affectionEffects, affectionIcon, affectionName, healthShareStory
} from "@/src/display/Affections";
import { signedAmount } from "@/src/display/OutcomeEffects";
import { joinLines } from "@/src/display/Paragraphs";
import { plainStory } from "@/src/display/Markdown";
import {
	isQuestCompleted, questCounts, questIcon, questName, questStepLabel
} from "@/src/display/Quests";
import {
	ADVENTURE_HOME, ADVENTURE_QUESTS
} from "@/src/navigation/AdventureTools";
import { useBlessingAnnouncement } from "@/src/store/BlessingAnnouncementStore";
import { useCityStayScore } from "@/src/store/CityStayScoreStore";
import { useFight } from "@/src/store/FightStore";
import { useKingChallengeTierReached } from "@/src/store/KingChallengeStore";
import { useLevelUp } from "@/src/store/LevelUpStore";
import {
	News, newsStore, useNews
} from "@/src/store/NewsStore";
import { useOutcomeShown } from "@/src/store/OutcomeShownStore";
import { i18n } from "@/src/translations/i18n";

const TOAST_EMBLEM_SIZE = 24;

type NewsToastContent = {
	icon: string | null; title: string; subtitle?: string; value?: ToastValue; route?: Href;
};

function endedStory(news: Extract<AffectionNews, { type: typeof AFFECTION_NEWS.ENDED }>): string {
	const {
		remainingAffectionId, caughtAffectionId
	} = news;
	if (remainingAffectionId && news.cause === ALTERATION_END_CAUSES.COOKED_REMEDY) {
		return i18n.t("app:affection.partialCure", { affection: affectionName(remainingAffectionId) });
	}
	return plainStory(joinLines([
		i18n.t(`models:alterations.ended.${caughtAffectionId ? `caught.${caughtAffectionId}` : `descriptions.${news.alterationId}`}`),
		news.healthAffectionShare && healthShareStory(news.healthAffectionShare),
		news.healingRestored && i18n.t("commands:report.status.healingRestored"),
		remainingAffectionId && remainingAffectionId !== news.healthAffectionShare?.affectionId
			&& i18n.t("models:alterations.ended.remainingAffection", { affectionId: remainingAffectionId })
	]));
}

/** A story that opens with the emoji of the affection needs no emblem beside it. */
function affectionToast(news: AffectionNews): NewsToastContent {
	switch (news.type) {
		case AFFECTION_NEWS.FALLEN: {
			const { sheet } = news.notice;
			return {
				icon: affectionIcon(sheet.affectionId),
				title: i18n.t(`app:affection.news.${news.notice.previousAffectionId === sheet.affectionId ? "prolonged" : "fallen"}`, { affection: affectionName(sheet.affectionId) }),
				subtitle: plainStory(affectionEffects(sheet)[0] ?? i18n.t("app:affection.news.seeRemedies")),
				route: ADVENTURE_HOME
			};
		}
		case AFFECTION_NEWS.ENDED:
			return {
				icon: null,
				title: i18n.t("app:affection.news.ended", { affection: affectionName(news.alterationId) }),
				subtitle: endedStory(news),
				...news.healthRecovered
					? { value: {
						amount: signedAmount(news.healthRecovered), unit: "health"
					} }
					: {}
			};
		case AFFECTION_NEWS.HEALTH_LOST:
			return {
				icon: affectionIcon(news.affectionId),
				title: affectionName(news.affectionId),
				subtitle: i18n.t("app:affection.news.healthLost"),
				value: {
					amount: signedAmount(-news.healthLost), unit: "lostHealth"
				}
			};
		default:
			return {
				icon: null,
				title: i18n.t("app:affection.news.healthAffected"),
				subtitle: plainStory(healthShareStory(news.share))
			};
	}
}

const QUEST_TITLES: Record<QuestUpdateKind, string> = {
	[QUEST_UPDATE_KINDS.OBTAINED]: "app:quests.toast.obtained",
	[QUEST_UPDATE_KINDS.PROGRESSED]: "app:quests.toast.progressed",
	[QUEST_UPDATE_KINDS.COMPLETED]: "app:quests.toast.completed"
};

function questToast({
	quest, update
}: QuestUpdatedRes): NewsToastContent {
	const {
		done, total
	} = questCounts(quest);
	const nextStep = quest.kind === "steps" && !isQuestCompleted(quest) ? questStepLabel(quest, quest.stepsDone) : null;
	return {
		icon: questIcon(quest),
		title: i18n.t(QUEST_TITLES[update], { quest: questName(quest) }),
		subtitle: nextStep
			? plainStory(i18n.t("app:quests.toast.nextStep", { step: nextStep }))
			: i18n.t("app:quests.toast.found", {
				done, total
			}),
		route: ADVENTURE_QUESTS
	};
}

function newsContent(news: News): NewsToastContent {
	switch (news.kind) {
		case "affection": return affectionToast(news.news);
		case "quest": return questToast(news.update);
		case "randomDestination": return {
			icon: affectionIcon(news.destination.affectionId),
			title: i18n.t("app:affection.news.lost"),
			subtitle: i18n.t("app:affection.news.lostTowards", { destination: i18n.t(`models:map_locations.${news.destination.mapId}.name`) })
		};
		case "unansweredDestination": return {
			icon: AppIcons.getIcon("other.walking"),
			title: i18n.t("app:adventure.unanswered.title"),
			subtitle: i18n.t("app:adventure.unanswered.towards", { destination: i18n.t(`models:map_locations.${news.mapId}.name`) })
		};
		default: return {
			icon: AppIcons.getIconOrNull("city.apartmentNotary.menu"),
			title: i18n.t("commands:report.debt.title"),
			subtitle: i18n.t("commands:report.debt.nowRepayable")
		};
	}
}

/** The gains of the moment are told first, and nothing covers a fight or the result of an action. */
function useNewsTurn(): boolean {
	const myTurn = useAnnouncementTurn();
	const outcomeShown = useOutcomeShown();
	const { visible: fighting } = useFight();
	const gainsToldFirst = [
		useLevelUp(),
		useCityStayScore(),
		useKingChallengeTierReached(),
		useBlessingAnnouncement()
	].some(Boolean);
	return myTurn && ![
		gainsToldFirst,
		outcomeShown,
		fighting
	].includes(true);
}

/** What happens to the character on its own, one piece of news at a time, once the gains of the moment have been told. */
export function NewsToast(): ReactNode {
	const router = useRouter();
	const queued = useNews();
	const myTurn = useNewsTurn();
	if (!queued || !myTurn) {
		return null;
	}
	const {
		icon, title, subtitle, value, route
	} = newsContent(queued.news);
	return <Toast
		key={queued.id}
		{...icon ? { emblem: <TwemojiIcon emoji={icon} size={TOAST_EMBLEM_SIZE} /> } : {}}
		title={title}
		{...subtitle ? { subtitle } : {}}
		{...value ? { value } : {}}
		sound="notice"
		onDismiss={(): void => newsStore.told(queued.id)}
		{...route
			? { onPress: (): void => {
				newsStore.told(queued.id);
				router.navigate(route);
			} }
			: {}}
	/>;
}
