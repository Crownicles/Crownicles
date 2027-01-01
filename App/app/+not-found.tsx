import {
	useFocusEffect, useRouter
} from "expo-router";
import {
	ReactNode, useCallback
} from "react";

/**
 * A link this version of the app does not know, from an old notification for one, leads home rather than to a dead end.
 * It goes back to the app already open: redirecting would lay a second one over it, and the messages would come down
 * on the one that is hidden.
 */
export default function NotFoundScreen(): ReactNode {
	const router = useRouter();
	useFocusEffect(useCallback(() => {
		router.dismissTo("/");
	}, [router]));
	return null;
}
