/**
 * Constants for report use-tokens validation reasons
 */
export const USE_TOKENS_VALIDATION_REASONS = {
	NOT_ELIGIBLE: "not_eligible",
	INSUFFICIENT_TOKENS: "insufficient_tokens"
} as const;

export type UseTokensValidationReason = typeof USE_TOKENS_VALIDATION_REASONS[keyof typeof USE_TOKENS_VALIDATION_REASONS];
