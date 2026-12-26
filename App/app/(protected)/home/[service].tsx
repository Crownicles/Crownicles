import { ReactNode } from "react";
import {
	useLocalSearchParams, useRouter
} from "expo-router";
import { HomeServicePage } from "@/src/components/HomeServicePage";
import {
	HOME_SERVICES, HomeService
} from "@/src/navigation/HomeServices";
import { DetailScreen } from "@/src/design/DetailScreen";
import { Note } from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";

export default function HomeServiceScreen(): ReactNode {
	const { service } = useLocalSearchParams();
	const router = useRouter();
	const close = (): void => {
		if (router.canGoBack()) {
			router.back();
		}
		else { router.replace("/"); }
	};
	const known = Object.values(HOME_SERVICES).find((candidate): candidate is HomeService => candidate === service);
	return known
		? <HomeServicePage service={known} onClose={close} />
		: <DetailScreen eyebrow={i18n.t("app:city.labels.home")} title={i18n.t("app:city.labels.home")} onClose={close}><Note>{i18n.t("app:common.error")}</Note></DetailScreen>;
}
