import {
	ReactNode, useEffect
} from "react";
import { GuildPageView } from "@/app/(protected)/(tabs)/guild/[page]";
import {
	TabHome, useOpenTabPage
} from "@/src/navigation/TabStack";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useOwnGuild } from "@/src/store/useGuild";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { GuildOverview } from "@/src/components/Guild";
import { GuildAbsent } from "@/src/components/GuildAbsent";
import { Screen } from "@/src/design/Primitives";
import { guildFoundingDraft } from "@/src/store/GuildFoundingDraft";

export function GuildHome(): ReactNode {
	const openPage = useOpenTabPage();
	const state = useOwnGuild();
	const inGuild = state.status === "ready" && state.data.foundGuild;
	useEffect(() => {
		if (inGuild) {
			guildFoundingDraft.forget();
		}
	}, [inGuild]);
	return <Screen><GameQueryContent state={state} entity={GAME_ENTITIES.GUILD}>{data => data.foundGuild && data.data
		? <GuildOverview guild={data.data} onPage={(page): void => openPage(`/guild/${page}`)} />
		: <GuildAbsent />}</GameQueryContent></Screen>;
}

/** Beside the guild, its domain; to a player without one, those that are recruiting. */
function BesideGuild(): ReactNode {
	const state = useOwnGuild();
	if (state.status !== "ready") {
		return null;
	}
	return <GuildPageView page={state.data.foundGuild ? "domain" : "join"} onClose={(): void => undefined} />;
}

export default function Guild(): ReactNode {
	return <TabHome home={<GuildHome />} beside={<BesideGuild />} />;
}
