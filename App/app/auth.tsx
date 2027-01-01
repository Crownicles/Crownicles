import { useEffect } from "react";
import {
	useLocalSearchParams, useRouter
} from "expo-router";
import { maybeCompleteAuthSession } from "expo-web-browser";
import { View } from "react-native";
import {
	SignInReturn, signInReturned
} from "@/src/authentication/InterruptedSignIn";

maybeCompleteAuthSession();

/**
 * Android also hands the sign-in redirect to the router: the screen that started the sign-in lies right below. When the phone
 * closed the app meanwhile, nobody awaits that answer any more: it is kept for the login screen, which finishes the sign-in.
 */
export default function AuthRedirect(): React.ReactElement {
	const router = useRouter();
	const {
		state, code
	} = useLocalSearchParams<SignInReturn>();
	useEffect(() => {
		signInReturned({
			...state ? { state } : {}, ...code ? { code } : {}
		});
		if (router.canGoBack()) {
			router.back();
		}
		else {
			router.replace("/");
		}
	}, [
		router,
		state,
		code
	]);
	return <View />;
}
