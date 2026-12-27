import {
	ReactNode, useEffect, useRef
} from "react";
import {
	useIsFocused, useLocalSearchParams
} from "expo-router";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useOwnPet } from "@/src/store/useKnownPet";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { PetNickname } from "@/src/components/PetNickname";
import { PetSale } from "@/src/components/PetSale";
import { DetailScreen } from "@/src/design/DetailScreen";
import { JOURNEY_TABS } from "@/src/journey/Journey";
import { useLeaveTabPage } from "@/src/navigation/TabPages";
import { Note } from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";

const PET_PAGES = {
	rename: PetNickname, sell: PetSale
} as const;
type PetPageName = keyof typeof PET_PAGES;
const PET_PAGE_TITLES = {
	rename: "app:pet.care.rename", sell: "app:pet.sale.title"
} as const;

function isPetPage(page: string | string[] | undefined): page is PetPageName {
	return typeof page === "string" && page in PET_PAGES;
}

/** Both sub-pages act on the pet itself, so they read the same query as the overview. */
function PetPageContent({
	page, onSold
}: {
	page: PetPageName; onSold: () => void;
}): ReactNode {
	const state = useOwnPet();
	const focused = useIsFocused();
	const hadPet = useRef(false);
	const gone = state.status === "empty";
	useEffect(() => {
		if (state.status === "ready") {
			hadPet.current = true;
		}

		// The pet is gone while this page was open: there is nothing left to sell here. Behind another tab, the page waits to be back on screen.
		if (gone && focused && hadPet.current && page === "sell") {
			hadPet.current = false;
			onSold();
		}
	});
	if (gone) {
		return <Note>{i18n.t("app:pet.noPet")}</Note>;
	}
	const Content: ({ pet }: { pet: OwnedPet }) => ReactNode = PET_PAGES[page];
	return <GameQueryContent state={state} entity={GAME_ENTITIES.PET}>{data => <Content pet={data.pet} />}</GameQueryContent>;
}

export default function PetPageScreen(): ReactNode {
	const { page } = useLocalSearchParams();
	const close = useLeaveTabPage(JOURNEY_TABS.PET);
	if (!isPetPage(page)) {
		return <DetailScreen title={i18n.t("app:pet.eyebrow")} eyebrow={i18n.t("app:pet.eyebrow")} onClose={close}><Note>{i18n.t("app:common.error")}</Note></DetailScreen>;
	}
	return <DetailScreen title={i18n.t(PET_PAGE_TITLES[page])} eyebrow={i18n.t("app:pet.eyebrow")} onClose={close}><PetPageContent page={page} onSold={close} /></DetailScreen>;
}
