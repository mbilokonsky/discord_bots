import { Message } from 'discord.js';
import { BotLogger } from './logger';

/**
 * Fetches recent messages from the channel to provide context for the LLM.
 * Includes handling for image attachments and reply metadata.
 */
export async function getRecentMessages(message: Message, logger: BotLogger, currentBotId: string, limit: number = 10): Promise<string> {
    try {
        const messages = await message.channel.messages.fetch({ limit });
        const context = messages
            .reverse()
            .map(m => {
                // Resolve mentions
                let content = m.content;
                m.mentions.users.forEach(user => {
                    content = content.replace(new RegExp(`<@!?${user.id}>`, 'g'), `@${user.username}`);
                });

                // Handle authorship
                const authorName = m.author.id === currentBotId
                    ? `${m.author.username} (You)`
                    : m.author.username;

                const attachmentInfo = m.attachments.size > 0 ? ' [Image Attachment]' : '';
                const replyInfo = m.reference && m.mentions.repliedUser
                    ? ` (Replying to ${m.mentions.repliedUser.username})`
                    : '';
                return `${authorName}: ${content}${attachmentInfo}${replyInfo}`;
            })
            .join('\n');
        return context;
    } catch (error) {
        logger.error(`Error fetching message history: ${error}`);
        return '';
    }
}

/**
 * Checks if the bot should ignore the message due to a long chain of bot replies.
 * Returns true if the message should be ignored.
 */
export async function shouldIgnoreBotChain(message: Message, maxChainLength: number, logger: BotLogger): Promise<boolean> {
    if (!message.author.bot) {
        return false;
    }

    try {
        // Fetch recent messages to check for bot chains
        const messages = await message.channel.messages.fetch({ limit: maxChainLength });

        // If we have enough messages and they are ALL from bots, stop
        if (messages.size >= maxChainLength && messages.every(m => m.author.bot)) {
            return true;
        }
    } catch (error) {
        logger.error(`Error checking bot chain: ${error}`);
    }

    return false;
}
