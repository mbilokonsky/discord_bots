export interface ModelPricing {
    input: number; // Cost per 1M tokens
    output: number; // Cost per 1M tokens
}

export const PRICING: Record<string, ModelPricing> = {
    // Gemini Models
    'gemini-3-pro-preview': { input: 2.00, output: 12.00 }, // Gemini 3.0 Pro Preview
    'gemini-2.5-pro': { input: 1.25, output: 10.00 },
    'gemini-2.5-flash': { input: 0.15, output: 0.60 },

    // Claude Models
    'claude-4-5-sonnet': { input: 3.00, output: 15.00 },
    'claude-sonnet-4-5': { input: 3.00, output: 15.00 }, // Alias
    'claude-4-5-haiku': { input: 1.00, output: 5.00 },
    'claude-haiku-4-5': { input: 1.00, output: 5.00 }, // Alias
    'claude-4-1-opus': { input: 20.00, output: 80.00 },
    'claude-opus-4-1': { input: 20.00, output: 80.00 }, // Alias
    'claude-4-1-sonnet': { input: 5.00, output: 25.00 },
    'claude-sonnet-4-1': { input: 5.00, output: 25.00 }, // Alias

    // Fallbacks/Legacy (keeping some for safety but prioritizing new ones)
    'claude-3-5-sonnet': { input: 3.00, output: 15.00 },
};

export class CostEstimator {
    static calculateCost(model: string, inputTokens: number, outputTokens: number): number {
        // Normalize model name to find a match
        const normalizedModel = model.toLowerCase();

        // Find the best matching pricing key
        // e.g. "claude-3-5-sonnet-20241022" should match "claude-3-5-sonnet"
        const pricingKey = Object.keys(PRICING).find(key => normalizedModel.includes(key));

        if (!pricingKey) {
            return 0; // Unknown model
        }

        const pricing = PRICING[pricingKey];
        const inputCost = (inputTokens / 1_000_000) * pricing.input;
        const outputCost = (outputTokens / 1_000_000) * pricing.output;

        return inputCost + outputCost;
    }

    static formatCost(cost: number): string {
        if (cost === 0) return '$0.00';
        if (cost < 0.01) return `$${cost.toFixed(6)}`;
        return `$${cost.toFixed(4)}`;
    }
}
