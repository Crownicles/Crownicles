import { ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppIcons } from "@/src/AppIcons";
import {
	QuickAction, QuickActions
} from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import {
	ADVENTURE_JOURNAL, ADVENTURE_MAP, ADVENTURE_MISSIONS
} from "@/src/navigation/AdventureTools";
import { useMissionsToClaim } from "@/src/store/useClaimables";
import { i18n } from "@/src/translations/i18n";

/** The map, the missions and the memories, as on the road. */
export function CityTools(): ReactNode {
	const router = useRouter();
	const missionsToClaim = useMissionsToClaim();
	return <View style={{ marginBottom: Theme.spacing.xl }}><QuickActions>
		<QuickAction icon={AppIcons.getIcon("expedition.map")} onPress={(): void => router.navigate(ADVENTURE_MAP)}>{i18n.t("app:map.title")}</QuickAction>
		<QuickAction icon={AppIcons.getIcon("missions.campaign")} badge={missionsToClaim} onPress={(): void => router.navigate(ADVENTURE_MISSIONS)}>{i18n.t("app:profile.titles.missions")}</QuickAction>
		<QuickAction icon={AppIcons.getIcon("navigation.journal")} onPress={(): void => router.navigate(ADVENTURE_JOURNAL)}>{i18n.t("app:adventure.journal.title")}</QuickAction>
	</QuickActions></View>;
}
