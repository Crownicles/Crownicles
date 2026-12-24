import { GameRules } from "./GameRules";

export type AssetsBundleLanguage = "fr" | "en" | "it" | "es" | "de" | "pt" | "id";

export interface AssetsBundle {
	language: AssetsBundleLanguage;
	namespaces: Record<string, object>;
	icons: Record<string, unknown>;
	rules: GameRules;
}
