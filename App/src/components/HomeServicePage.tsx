import { ReactNode } from "react";
import { HomeChest } from "@/src/components/HomeChest";
import { HomeCooking } from "@/src/components/HomeCooking";
import { HomeGarden } from "@/src/components/HomeGarden";
import {
	HOME_SERVICES, HomeService
} from "@/src/navigation/HomeServices";
import { DetailScreen } from "@/src/design/DetailScreen";
import { i18n } from "@/src/translations/i18n";

const SERVICE_PAGES: Record<HomeService, {
	title: string; Content: () => ReactNode;
}> = {
	[HOME_SERVICES.CHEST]: {
		title: "app:homeChest.title", Content: HomeChest
	},
	[HOME_SERVICES.COOKING]: {
		title: "app:city.labels.cooking", Content: HomeCooking
	},
	[HOME_SERVICES.GARDEN]: {
		title: "app:city.labels.garden", Content: HomeGarden
	}
};

/** A service of the player's home, on its own route or beside the city it was opened from. */
export function HomeServicePage({
	service, onClose, overlay = false
}: {
	service: HomeService; onClose: () => void; overlay?: boolean;
}): ReactNode {
	const {
		title, Content
	} = SERVICE_PAGES[service];
	return <DetailScreen eyebrow={i18n.t("app:city.labels.home")} title={i18n.t(title)} onClose={onClose} {...overlay ? { overlay } : {}}><Content /></DetailScreen>;
}
