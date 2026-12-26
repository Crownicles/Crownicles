import { ReactNode } from "react";
import { useLocalSearchParams } from "expo-router";
import {
	FightHistory, Leagues
} from "@/src/components/ArenaReferences";
import { Classes } from "@/src/components/Classes";
import { GloryRankings } from "@/src/components/Rankings";
import { DetailScreen } from "@/src/design/DetailScreen";
import { JOURNEY_TABS } from "@/src/journey/Journey";
import { useLeaveTabPage } from "@/src/navigation/TabPages";
import { Note } from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";

const ARENA_PAGES = {
	classes: Classes, history: FightHistory, leagues: Leagues, rankings: GloryRankings
} as const;
type ArenaPage = keyof typeof ARENA_PAGES;

function isArenaPage(page: string | string[] | undefined): page is ArenaPage {
	return typeof page === "string" && page in ARENA_PAGES;
}

export function ArenaPageView({
	page, onClose
}: {
	page: ArenaPage; onClose: () => void;
}): ReactNode {
	const Content = ARENA_PAGES[page];
	return <DetailScreen title={i18n.t(`app:arena.pages.${page}`)} eyebrow={i18n.t("app:arena.eyebrow")} onClose={onClose}><Content /></DetailScreen>;
}

export default function ArenaPageScreen(): ReactNode {
	const { page } = useLocalSearchParams();
	const close = useLeaveTabPage(JOURNEY_TABS.ARENA);
	if (!isArenaPage(page)) {
		return <DetailScreen title={i18n.t("app:arena.title")} eyebrow={i18n.t("app:arena.eyebrow")} onClose={close}><Note>{i18n.t("app:common.error")}</Note></DetailScreen>;
	}
	return <ArenaPageView page={page} onClose={close} />;
}
