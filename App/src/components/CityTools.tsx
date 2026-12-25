import { ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppIcons } from "@/src/AppIcons";
import {
	QuickAction, QuickActions
} from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import {
	ADVENTURE_JOURNAL, ADVENTURE_MAP
} from "@/src/navigation/AdventureTools";
import { i18n } from "@/src/translations/i18n";

/** The map and the memories, as on the road; the missions have their own board in the city. */
export function CityTools(): ReactNode {
	const router = useRouter();
	return <View style={{ marginBottom: Theme.spacing.xl }}><QuickActions>
		<QuickAction icon={AppIcons.getIcon("expedition.map")} onPress={(): void => router.navigate(ADVENTURE_MAP)}>{i18n.t("app:map.title")}</QuickAction>
		<QuickAction icon={AppIcons.getIcon("navigation.journal")} onPress={(): void => router.navigate(ADVENTURE_JOURNAL)}>{i18n.t("app:adventure.journal.title")}</QuickAction>
	</QuickActions></View>;
}
