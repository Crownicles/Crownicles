import {
	ReactNode, useEffect, useRef
} from "react";
import {
	useIsFocused, useLocalSearchParams, useRouter
} from "expo-router";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useOwnGuild } from "@/src/store/useGuild";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import {
	GuildDeparture, GuildDepartureLink, GuildManagement, GuildStorage
} from "@/src/components/Guild";
import { GuildInvitation } from "@/src/components/GuildMembers";
import { GuildDomain } from "@/src/components/GuildDomain";
import { GuildShelter } from "@/src/components/PetManagement";
import { GuildRankings } from "@/src/components/Rankings";
import { GuildJoin } from "@/src/components/GuildRecruitment";
import { DetailScreen } from "@/src/design/DetailScreen";
import { JOURNEY_TABS } from "@/src/journey/Journey";
import { useLeaveTabPage } from "@/src/navigation/TabPages";
import { Note } from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";

/** The chief leaves from the domain; the way out needs the guild itself, so it reads the same query as the overview. */
function Domain(): ReactNode {
	const state = useOwnGuild();
	return <>
		<GuildDomain />
		<GameQueryContent state={state} entity={GAME_ENTITIES.GUILD}>{data => data.data
			? <GuildDepartureLink />
			: <Note>{i18n.t("app:guild.joinHint")}</Note>}</GameQueryContent>
	</>;
}

function Management(): ReactNode {
	const state = useOwnGuild();
	return <GameQueryContent state={state} entity={GAME_ENTITIES.GUILD}>{data => data.data
		? <GuildManagement guild={data.data} />
		: <Note>{i18n.t("app:guild.joinHint")}</Note>}</GameQueryContent>;
}

function Invitation(): ReactNode {
	const state = useOwnGuild();
	return <GameQueryContent state={state} entity={GAME_ENTITIES.GUILD}>{data => data.data
		? <GuildInvitation guild={data.data} />
		: <Note>{i18n.t("app:guild.joinHint")}</Note>}</GameQueryContent>;
}

/** Once the guild is left, nothing remains to do here nor on the page of the domain below: both give way to the tab itself. */
function Departure(): ReactNode {
	const state = useOwnGuild();
	const router = useRouter();
	const focused = useIsFocused();
	const belonged = useRef(false);
	const belongs = state.status === "ready" ? state.data.data !== undefined : null;
	useEffect(() => {
		// Kept open under another tab, the page waits to be seen again: it must not take the player away from there.
		if (!focused) {
			return;
		}
		if (belongs === false && belonged.current) {
			router.dismissTo("/guild");
		}
		belonged.current ||= belongs === true;
	}, [
		belongs,
		focused,
		router
	]);
	return <GameQueryContent state={state} entity={GAME_ENTITIES.GUILD}>{data => data.data
		? <GuildDeparture guild={data.data} />
		: <Note>{i18n.t("app:guild.joinHint")}</Note>}</GameQueryContent>;
}

const GUILD_PAGES = {
	storage: GuildStorage, shelter: GuildShelter, domain: Domain, manage: Management, rankings: GuildRankings, leave: Departure, invite: Invitation, join: GuildJoin
} as const;
type GuildPageName = keyof typeof GUILD_PAGES;

function isGuildPage(page: string | string[] | undefined): page is GuildPageName {
	return typeof page === "string" && page in GUILD_PAGES;
}

export function GuildPageView({
	page, onClose
}: {
	page: GuildPageName; onClose: () => void;
}): ReactNode {
	const Content = GUILD_PAGES[page];
	return <DetailScreen title={i18n.t(`app:guild.pages.${page}`)} eyebrow={i18n.t("app:guild.eyebrow")} onClose={onClose}><Content /></DetailScreen>;
}

export default function GuildPageScreen(): ReactNode {
	const { page } = useLocalSearchParams();
	const close = useLeaveTabPage(JOURNEY_TABS.GUILD);
	if (!isGuildPage(page)) {
		return <DetailScreen title={i18n.t("app:guild.eyebrow")} eyebrow={i18n.t("app:guild.eyebrow")} onClose={close}><Note>{i18n.t("app:common.error")}</Note></DetailScreen>;
	}
	return <GuildPageView page={page} onClose={close} />;
}
