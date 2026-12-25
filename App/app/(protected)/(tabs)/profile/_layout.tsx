import { ReactNode } from "react";
import { ProfileHome } from "@/app/(protected)/(tabs)/profile/index";
import { TabStack } from "@/src/navigation/TabStack";

/**
 * A sub-page opened directly (a tapped notification, a link) still has the tab's home under it: back returns
 * there, and the tab does not stay stuck on that sub-page.
 */
// eslint-disable-next-line camelcase -- name imposed by expo-router
export const unstable_settings = { anchor: "index" };

export default function ProfileLayout(): ReactNode {
	return <TabStack home={<ProfileHome />} />;
}
