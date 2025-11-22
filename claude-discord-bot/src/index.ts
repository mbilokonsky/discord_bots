import { Client, GatewayIntentBits, Events, Message, ActivityType } from 'discord.js';
import Anthropic from '@anthropic-ai/sdk';
import * as dotenv from 'dotenv';
import * as cheerio from 'cheerio';
import { Scratchpad, BotLogger, CostEstimator, ImageProcessor, getRecentMessages, shouldIgnoreBotChain } from '@bots/common';
import { botConfig } from './bot_config';


// Load environment variables
dotenv.config();

// Validate environment variables
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-3-5-sonnet-20241022'; // Default to Claude 3.5 Sonnet
const ALLOWED_CHANNEL_ID = process.env.ALLOWED_CHANNEL_ID; // Optional: restrict to specific channel

if (!DISCORD_TOKEN) {
    throw new Error('DISCORD_TOKEN is not set in environment variables');
}

if (!ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is not set in environment variables');
}

// Initialize Discord client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\nGracefully shutting down...');
    await client.destroy();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('\nGracefully shutting down...');
    await client.destroy();
    process.exit(0);
});

// Initialize Anthropic Claude
const anthropic = new Anthropic({
    apiKey: ANTHROPIC_API_KEY,
});

// Initialize scratchpad
const scratchpad = new Scratchpad(botConfig.name);

// Define tools for Claude
const tools: Anthropic.Tool[] = [
    {
        name: 'set_scratchpad',
        description: 'Store a note or preference in your persistent scratchpad. Use this to remember user preferences, conversation context, or any important information across messages.',
        input_schema: {
            type: 'object',
            properties: {
                key: { type: 'string', description: 'A unique identifier for this note (e.g., "speaking_style", "user_preference")' },
                value: { type: 'string', description: 'The value to store' },
                added_by: { type: 'string', description: 'Username of who requested this' }
            },
            required: ['key', 'value', 'added_by']
        }
    },
    {
        name: 'get_scratchpad',
        description: 'Retrieve a note from your scratchpad by key',
        input_schema: {
            type: 'object',
            properties: {
                key: { type: 'string', description: 'The key to look up' }
            },
            required: ['key']
        }
    },
    {
        name: 'delete_scratchpad',
        description: 'Remove a note from your scratchpad',
        input_schema: {
            type: 'object',
            properties: {
                key: { type: 'string', description: 'The key to delete' }
            },
            required: ['key']
        }
    },
    {
        name: 'list_scratchpad',
        description: 'List all notes in your scratchpad',
        input_schema: {
            type: 'object',
            properties: {}
        }
    },
    {
        name: 'fetch_url',
        description: 'Fetch and read content from a URL. Use this when users share links and you need to understand the content to engage meaningfully.',
        input_schema: {
            type: 'object',
            properties: {
                url: { type: 'string', description: 'The URL to fetch' }
            },
            required: ['url']
        }
    }
];

// Tool execution function
async function executeTool(toolName: string, toolInput: any): Promise<string> {
    switch (toolName) {
        case 'set_scratchpad':
            scratchpad.set(toolInput.key, toolInput.value, toolInput.added_by);
            return `Set scratchpad entry: ${toolInput.key} = ${toolInput.value}`;
        case 'get_scratchpad':
            const entry = scratchpad.get(toolInput.key);
            return entry ? `${entry.key}: ${entry.value} (added by ${entry.addedBy})` : `No entry found for key: ${toolInput.key}`;
        case 'delete_scratchpad':
            const deleted = scratchpad.delete(toolInput.key);
            return deleted ? `Deleted scratchpad entry: ${toolInput.key}` : `No entry found for key: ${toolInput.key}`;
        case 'list_scratchpad':
            return scratchpad.toString();
        case 'fetch_url':
            try {
                const response = await fetch(toolInput.url);
                if (!response.ok) {
                    return `Failed to fetch URL: ${response.status} ${response.statusText}`;
                }
                const contentType = response.headers.get('content-type') || '';
                const text = await response.text();

                // If it's HTML, extract text content
                if (contentType.includes('text/html')) {
                    const $ = cheerio.load(text);
                    // Remove script and style elements
                    $('script, style').remove();
                    // Get text content
                    const content = $('body').text().trim().replace(/\s+/g, ' ');
                    // Truncate if too long
                    const maxLength = 10000;
                    if (content.length > maxLength) {
                        return content.substring(0, maxLength) + '... [truncated]';
                    }
                    if (content.length === 0) {
                        return 'No text content found in the page';
                    }
                    return content;
                } else {
                    // For non-HTML content, return as-is (truncated)
                    const maxLength = 10000;
                    if (text.length > maxLength) {
                        return text.substring(0, maxLength) + '... [truncated]';
                    }
                    return text;
                }
            } catch (error) {
                return `Error fetching URL: ${error}`;
            }
        default:
            return 'Unknown tool';
    }
}

// Token usage tracking
let totalTokensUsed = { input: 0, output: 0, total: 0, cost: 0 };

// Initialize logger
const logger = new BotLogger('magenta');

// Bot ready event
client.once(Events.ClientReady, c => {
    logger.startup(c.user.tag, CLAUDE_MODEL, ALLOWED_CHANNEL_ID);

    // Set custom status
    c.user.setActivity('Active 🟢', { type: ActivityType.Custom });
});


// Message handler - ambient bot that decides when to participate
client.on(Events.MessageCreate, async (message: Message) => {
    // Ignore messages from ourselves
    if (message.author.id === client.user!.id) return;

    // Check if restricted to a specific channel
    if (ALLOWED_CHANNEL_ID && message.channelId !== ALLOWED_CHANNEL_ID) return;

    // Generate unique operation ID
    const operationId = `${Date.now()}-${message.id}`;
    const truncatedMsg = message.content.length > 60
        ? message.content.substring(0, 60) + '...'
        : message.content;

    logger.startOperation(operationId, `Processing message from ${message.author.username}: ${truncatedMsg}`);

    // Circuit Breaker: Prevent infinite bot loops
    if (await shouldIgnoreBotChain(message, botConfig.maxBotReplyChain, logger)) {
        logger.completeOperation(operationId, `⏭️  SKIP | ${truncatedMsg} | Max bot chain of ${botConfig.maxBotReplyChain} reached`);
        return;
    }

    try {
        logger.startSubStep(operationId, 'fetch_history');
        const context = await getRecentMessages(message, logger, client.user!.id);
        logger.completeSubStep(operationId, 'fetch_history', 'Fetched message history');

        // Check if bot is mentioned by name or @mention
        const botMentioned = message.mentions.has(client.user!) ||
            message.content.toLowerCase().includes(botConfig.name.toLowerCase());

        // Get current scratchpad state
        const scratchpadState = scratchpad.toString();

        logger.startSubStep(operationId, 'tool_phase');
        logger.updateOperation(operationId, `Checking for tool use...`);

        // PHASE 1: Let the bot use tools if needed (without making a decision yet)
        const toolPhasePrompt = `${botConfig.systemPrompt}

Your Discord username is: ${botConfig.name}

Your current scratchpad (persistent memory):
${scratchpadState}

Recent conversation:
${context}

Latest message from ${message.author.username}: ${message.content}

First, check if you need to update your scratchpad based on this message. For example:
- If someone asks you to change how you speak, use set_scratchpad
- If someone asks you to remember something, use set_scratchpad
- If someone asks you to forget something, use delete_scratchpad

If you don't need to use any tools, just say "No tools needed."`;

        let toolResponse = await anthropic.messages.create({
            model: CLAUDE_MODEL,
            max_tokens: 1024,
            tools: tools,
            messages: [{
                role: 'user',
                content: toolPhasePrompt
            }]
        });

        // Handle tool use in tool phase
        let conversationMessages: Anthropic.MessageParam[] = [{
            role: 'user',
            content: toolPhasePrompt
        }];

        let toolUseCount = 0;
        const maxToolUses = 5;

        while (toolResponse.stop_reason === 'tool_use' && toolUseCount < maxToolUses) {
            toolUseCount++;

            // Add assistant's response to conversation
            conversationMessages.push({
                role: 'assistant',
                content: toolResponse.content
            });

            // Execute tools and collect results
            const toolResults: Anthropic.ToolResultBlockParam[] = [];

            for (const block of toolResponse.content) {
                if (block.type === 'tool_use') {
                    logger.updateOperation(operationId, `Using tool: ${block.name}(${JSON.stringify(block.input)})`);
                    const result = await executeTool(block.name, block.input);
                    toolResults.push({
                        type: 'tool_result',
                        tool_use_id: block.id,
                        content: result
                    });
                }
            }

            // Add tool results to conversation
            conversationMessages.push({
                role: 'user',
                content: toolResults
            });

            // Continue conversation
            toolResponse = await anthropic.messages.create({
                model: CLAUDE_MODEL,
                max_tokens: 1024,
                tools: tools,
                messages: conversationMessages
            });
        }

        logger.completeSubStep(operationId, 'tool_phase', 'Tool phase complete');
        logger.startSubStep(operationId, 'decision');
        logger.updateOperation(operationId, `Making decision...`);

        // PHASE 2: Now make the decision (without tools)
        const updatedScratchpadState = scratchpad.toString();

        // Check for images
        let imageBlock: Anthropic.ImageBlockParam | null = null;
        const imageAttachment = message.attachments.find(att =>
            att.contentType?.startsWith('image/')
        );

        if (imageAttachment) {
            // Claude supports: jpeg, png, gif, webp
            const supportedClaudeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
            if (imageAttachment.contentType && supportedClaudeTypes.includes(imageAttachment.contentType)) {
                try {
                    const { base64, mimeType } = await ImageProcessor.processImage(imageAttachment.url);
                    imageBlock = {
                        type: 'image',
                        source: {
                            type: 'base64',
                            media_type: mimeType as any,
                            data: base64
                        }
                    };
                    logger.updateOperation(operationId, `Processing image: ${imageAttachment.name}`);
                } catch (error) {
                    logger.error(`Failed to process image: ${error}`);
                }
            } else {
                logger.info(`Skipping unsupported image type for Claude: ${imageAttachment.contentType}`);
            }
        }

        const decisionPrompt = `${botConfig.systemPrompt}

Your Discord username is: ${botConfig.name}

Your current scratchpad (persistent memory):
${updatedScratchpadState}

Recent conversation:
${context}

Latest message from ${message.author.username}: ${message.content} ${imageBlock ? '[Image Attached]' : ''}

${botMentioned ? 'NOTE: You were directly mentioned in this message - you should probably respond.' : ''}

Decide how to participate (if at all). Respond with a JSON object:
{
  "action": "reply" | "react" | "ignore",
  "content": "your response text (if action is reply, keep it under ${botConfig.maxResponseLength} characters)",
  "emoji": "emoji character (if action is react, use a single emoji that fits the message)",
  "reasoning": "brief explanation of your decision"
}

Remember: Stay true to your personality (${botConfig.personality}). Participation level: ${botConfig.participationLevel}.

Respond ONLY with valid JSON.`;

        const messageContent: Anthropic.MessageParam['content'] = [
            { type: 'text', text: decisionPrompt }
        ];

        if (imageBlock) {
            messageContent.push(imageBlock);
        }

        // Add decision prompt to the conversation (which includes tool results)
        conversationMessages.push({
            role: 'user',
            content: messageContent
        });

        const response = await anthropic.messages.create({
            model: CLAUDE_MODEL,
            max_tokens: 1024,
            messages: conversationMessages
        });

        // Extract final text response
        let responseText = '';
        for (const block of response.content) {
            if (block.type === 'text') {
                responseText += block.text;
            }
        }

        // Extract token usage
        const tokens = {
            input: response.usage.input_tokens,
            output: response.usage.output_tokens,
            cost: 0
        };

        // Calculate cost
        tokens.cost = CostEstimator.calculateCost(CLAUDE_MODEL, tokens.input, tokens.output);

        // Update running totals
        totalTokensUsed.input += tokens.input;
        totalTokensUsed.output += tokens.output;
        totalTokensUsed.total += tokens.input + tokens.output;
        totalTokensUsed.cost += tokens.cost;

        // Parse the JSON response
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            logger.error('No valid JSON found in response, ignoring message');
            return;
        }

        const decision = JSON.parse(jsonMatch[0]);

        logger.completeSubStep(operationId, 'decision', 'Decision made');

        // Log the decision with nice formatting
        logger.decision(operationId, decision.action, truncatedMsg, decision.reasoning, tokens, totalTokensUsed);

        // Execute the decision
        if (decision.action === 'reply' && decision.content) {
            // Show typing indicator
            if ('sendTyping' in message.channel) {
                await message.channel.sendTyping();
            }

            // Send the reply
            if (decision.content.length > 2000) {
                const chunks = decision.content.match(/[\s\S]{1,2000}/g) || [];
                for (const chunk of chunks) {
                    await message.reply(chunk);
                }
            } else {
                await message.reply(decision.content);
            }
        } else if (decision.action === 'react' && decision.emoji) {
            // Add emoji reaction
            await message.react(decision.emoji);
        }
        // If action is 'ignore', do nothing

    } catch (error) {
        logger.failOperation(operationId, `Error: ${error}`);
        // Don't reply with error messages for ambient mode - just log it
    }
});

// Login to Discord
client.login(DISCORD_TOKEN);
