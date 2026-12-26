import { Redirect } from "expo-router";
import { ReactNode } from "react";

/** A link this version of the app does not know, from an old notification for one, leads home rather than to a dead end. */
export default function NotFoundScreen(): ReactNode {
	return <Redirect href="/" />;
}
