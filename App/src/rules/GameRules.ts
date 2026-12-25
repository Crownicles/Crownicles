import type { GameRules } from "ws-packets/src/objects/GameRules";

let current: GameRules | null = null;

/** What a server may not know yet: the app does without rather than refuse its bundle. */
type OptionalSection = "playerSearch";

/** Every section the app reads: a bundle cached before a section was added must be fetched again, not trusted. */
const GAME_RULES_SECTIONS: Record<Exclude<keyof GameRules, OptionalSection>, true> = {
	textRules: true,
	guild: true,
	journeyLevels: true,
	fight: true,
	breathlessAttack: true,
	pet: true,
	friendlyFight: true,
	sailMaterialQuantity: true,
	cooldownHours: true,
	apartment: true,
	onboardingTrials: true,
	kingChallenge: true,
	affections: true,
	respawn: true,
	enchantments: true,
	royalBlacksmithItemLevel: true
};

export function hasEveryGameRule(rules: Record<string, unknown>): boolean {
	return Object.keys(GAME_RULES_SECTIONS).every(section => rules[section] !== undefined);
}

export function loadGameRules(rules: GameRules): void {
	current = rules;
}

/** Core's values, as the last assets bundle brought them; the boot gate holds every screen until then. */
export function gameRules(): GameRules {
	if (!current) {
		throw new Error("Game rules read before the assets bundle was applied.");
	}
	return current;
}
