import { ReactNode } from "react";
import { useLocalSearchParams } from "expo-router";
import { InventoryRes } from "ws-packets/src/fromServer/inventory/InventoryRes";
import { RequestState } from "@/src/store/useGameQuery";
import {
	useDailyBonusToClaim, useOwnInventory
} from "@/src/store/useClaimables";
import {
	Inventory, InventoryData
} from "@/src/components/Inventory";
import {
	Badges, Blessing, Guide
} from "@/src/components/CharacterReference";
import { Rankings } from "@/src/components/Rankings";
import { PrisonerRelease } from "@/src/components/Utilities";
import { DetailScreen } from "@/src/design/DetailScreen";
import { JOURNEY_TABS } from "@/src/journey/Journey";
import { useLeaveTabPage } from "@/src/navigation/TabPages";
import {
	EmptyState, Note
} from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";

const PROFILE_PAGES = [
	"inventory",
	"unlock",
	"guide",
	"blessing",
	"badges",
	"rankings"
] as const;
type ProfilePageName = typeof PROFILE_PAGES[number];

function isProfilePage(page: string | string[] | undefined): page is ProfilePageName {
	return typeof page === "string" && (PROFILE_PAGES as readonly string[]).includes(page);
}

function InventorySection({
	state, dailyBonusToClaim
}: {
	state: RequestState<InventoryRes>; dailyBonusToClaim: number;
}): ReactNode {
	const inventory = state.status === "ready" ? state.data : null;
	const inventoryData: InventoryData | null = inventory?.data ?? null;
	const emptyMessage = state.status === "failed"
		? i18n.t("app:common.error")
		: state.status === "ready"
			? i18n.t("app:profile.inventory.empty")
			: i18n.t("app:common.loading");
	return inventoryData
		? <Inventory
			inventoryData={inventoryData}
			artifacts={inventory ?? {}}
			dailyBonusToClaim={dailyBonusToClaim}
			{...inventory?.dailyBonusAvailableAt === undefined ? {} : { dailyBonusAvailableAt: inventory.dailyBonusAvailableAt }}
		/>
		: <EmptyState>{emptyMessage}</EmptyState>;
}

function ProfileInventory(): ReactNode {
	const dailyBonusToClaim = useDailyBonusToClaim();
	return <InventorySection state={useOwnInventory()} dailyBonusToClaim={dailyBonusToClaim} />;
}

function ProfilePageContent({ page }: { page: ProfilePageName }): ReactNode {
	switch (page) {
		case "inventory": return <ProfileInventory />;
		case "unlock": return <PrisonerRelease />;
		case "guide": return <Guide />;
		case "badges": return <Badges />;
		case "rankings": return <Rankings />;
		default: return <Blessing />;
	}
}

export function ProfilePageView({
	page, onClose
}: {
	page: ProfilePageName; onClose: () => void;
}): ReactNode {
	return <DetailScreen title={i18n.t(`app:profile.titles.${page}`)} eyebrow={i18n.t("app:profile.eyebrow")} onClose={onClose}><ProfilePageContent page={page} /></DetailScreen>;
}

export default function ProfilePageScreen(): ReactNode {
	const { page } = useLocalSearchParams();
	const close = useLeaveTabPage(JOURNEY_TABS.PROFILE);
	if (!isProfilePage(page)) {
		return <DetailScreen title={i18n.t("app:profile.eyebrow")} eyebrow={i18n.t("app:profile.eyebrow")} onClose={close}><Note>{i18n.t("app:common.error")}</Note></DetailScreen>;
	}
	return <ProfilePageView page={page} onClose={close} />;
}
