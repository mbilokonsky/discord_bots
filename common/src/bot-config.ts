export interface BotConfig {
    // Bot identity
    name: string;
    personality: string;

    // System prompt that defines the bot's behavior and personality
    systemPrompt: string;

    // Decision-making parameters
    participationLevel: 'minimal' | 'selective' | 'active';
    maxBotReplyChain: number; // Max consecutive bot messages to reply to

    // Response preferences
    maxResponseLength: number;
    useEmojis: boolean;

    // Tone adjustments
    formality: 'casual' | 'professional' | 'balanced';
    verbosity: 'concise' | 'detailed' | 'balanced';
}

export function createBotConfig(config: BotConfig): BotConfig {
    return config;
}
