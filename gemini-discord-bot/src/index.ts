import { Client, GatewayIntentBits, Events, Message, ActivityType } from 'discord.js';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import * as dotenv from 'dotenv';
import * as cheerio from 'cheerio';
import { Scratchpad, BotLogger, CostEstimator, ImageProcessor, getRecentMessages, shouldIgnoreBotChain } from '@bots/common';
import { botConfig } from './bot_config';

// Load environment variables
dotenv.config();

// Validate environment variables
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'; // Default to gemini-2.5-flash
const ALLOWED_CHANNEL_ID = process.env.ALLOWED_CHANNEL_ID; // Optional: restrict to specific channel

if (!DISCORD_TOKEN) {
    throw new Error('DISCORD_TOKEN is not set in environment variables');
}

if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set in environment variables');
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

// Initialize scratchpad
const scratchpad = new Scratchpad(botConfig.name);

// Define function tools for Gemini
const functions = {
    set_scratchpad: (args: { key: string; value: string; added_by: string }) => {
        scratchpad.set(args.key, args.value, args.added_by);
        return `Set scratchpad entry: ${args.key} = ${args.value}`;
    },
    get_scratchpad: (args: { key: string }) => {
        const entry = scratchpad.get(args.key);
        return entry ? `${entry.key}: ${entry.value} (added by ${entry.addedBy})` : `No entry found for key: ${args.key}`;
    },
    delete_scratchpad: (args: { key: string }) => {
        const deleted = scratchpad.delete(args.key);
        return deleted ? `Deleted scratchpad entry: ${args.key}` : `No entry found for key: ${args.key}`;
    },
    list_scratchpad: () => {
        return scratchpad.toString();
    },
    fetch_url: async (args: { url: string }) => {
        try {
            const response = await fetch(args.url);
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
    }
};

// Initialize Gemini AI with function calling
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
    model: GEMINI_MODEL,
    tools: [{
        functionDeclarations: [
            {
                name: 'set_scratchpad',
                description: 'Store a note or preference in your persistent scratchpad. Use this to remember user preferences, conversation context, or any important information across messages.',
                parameters: {
                    type: SchemaType.OBJECT,
                    properties: {
                        key: { type: SchemaType.STRING, description: 'A unique identifier for this note (e.g., "speaking_style", "user_preference")' },
                        value: { type: SchemaType.STRING, description: 'The value to store' },
                        added_by: { type: SchemaType.STRING, description: 'Username of who requested this' }
                    },
                    required: ['key', 'value', 'added_by']
                }
            },
            {
                name: 'get_scratchpad',
                description: 'Retrieve a note from your scratchpad by key',
                parameters: {
                    type: SchemaType.OBJECT,
                    properties: {
                        key: { type: SchemaType.STRING, description: 'The key to look up' }
                    },
                    required: ['key']
                }
            },
            {
                name: 'delete_scratchpad',
                description: 'Remove a note from your scratchpad',
                parameters: {
                    type: SchemaType.OBJECT,
                    properties: {
                        key: { type: SchemaType.STRING, description: 'The key to delete' }
                    },
                    required: ['key']
                }
            },
            {
                name: 'list_scratchpad',
                description: 'List all notes in your scratchpad',
                parameters: {
                    type: SchemaType.OBJECT,
                    properties: {}
                }
            },
            {
                name: 'fetch_url',
                description: 'Fetch and read content from a URL. Use this when users share links and you need to understand the content to engage meaningfully.',
                parameters: {
                    type: SchemaType.OBJECT,
                    properties: {
                        url: { type: SchemaType.STRING, description: 'The URL to fetch' }
                    },
                    required: ['url']
                }
            }
        ]
    }]
});

// Token usage tracking
let totalTokensUsed = { input: 0, output: 0, total: 0, cost: 0 };

// Initialize logger
const logger = new BotLogger('green');

// Bot ready event
client.once(Events.ClientReady, c => {
    logger.startup(c.user.tag, GEMINI_MODEL, ALLOWED_CHANNEL_ID);

    // Set custom status
    c.user.setActivity('Active 🟢', { type: ActivityType.Custom });
});


// Message handler - ambient bot that decides when to participate
client.on(Events.MessageCreate, async message => {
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
        const botMentioned = message.mentions.users.has(client.user!.id);

        // Get current scratchpad state
        const scratchpadState = scratchpad.toString();

        logger.startSubStep(operationId, 'tool_phase');
        logger.updateOperation(operationId, `Checking for tool use...`);

        // PHASE 1: Tool Use (if needed)
        const toolPhasePrompt = `You are ${botConfig.name}.
Current scratchpad state:
${scratchpadState}

Recent conversation:
${context}

Latest message: ${message.content}

Do you need to use any tools (scratchpad) to handle this message?
If yes, call the appropriate function.
If you don't need to use any tools, just respond with "No tools needed."`;

        const chat = model.startChat();
        let toolResult = await chat.sendMessage(toolPhasePrompt);
        let toolResponse = toolResult.response;

        // Handle function calls in tool phase
        let functionCallCount = 0;
        const maxFunctionCalls = 5;

        while (toolResponse.functionCalls() && functionCallCount < maxFunctionCalls) {
            functionCallCount++;
            const functionCalls = toolResponse.functionCalls();

            if (!functionCalls) break;

            // Execute each function call
            const functionResponses = [];
            for (const call of functionCalls) {
                const functionName = call.name as keyof typeof functions;
                const args = call.args;

                logger.updateOperation(operationId, `Using function: ${functionName}(${JSON.stringify(args)})`);

                if (functions[functionName]) {
                    const result = await functions[functionName](args as any);
                    functionResponses.push({
                        functionResponse: {
                            name: functionName,
                            response: { result }
                        }
                    });
                } else {
                    functionResponses.push({
                        functionResponse: {
                            name: functionName,
                            response: { error: 'Function not found' }
                        }
                    });
                }
            }

            // Continue the conversation with function results
            toolResult = await chat.sendMessage(functionResponses);
            toolResponse = toolResult.response;
        }

        logger.completeSubStep(operationId, 'tool_phase', 'Tool phase complete');
        logger.startSubStep(operationId, 'decision');
        logger.updateOperation(operationId, `Making decision...`);

        // PHASE 2: Now make the decision (without function calling)
        const updatedScratchpadState = scratchpad.toString();

        const decisionModel = genAI.getGenerativeModel({ model: GEMINI_MODEL }); // No tools

        // Check for images
        let imagePart: any = null;
        const imageAttachment = message.attachments.find(att =>
            att.contentType?.startsWith('image/')
        );

        if (imageAttachment) {
            try {
                const { base64, mimeType } = await ImageProcessor.processImage(imageAttachment.url);
                imagePart = {
                    inlineData: {
                        data: base64,
                        mimeType: mimeType
                    }
                };
                logger.updateOperation(operationId, `Processing image: ${imageAttachment.name}`);
            } catch (error) {
                logger.error(`Failed to process image: ${error}`);
            }
        }

        const decisionPrompt = `${botConfig.systemPrompt}

Your Discord username is: ${botConfig.name}

Your current scratchpad (persistent memory):
${updatedScratchpadState}

Recent conversation:
${context}

Latest message from ${message.author.username}: ${message.content} ${imagePart ? '[Image Attached]' : ''}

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

        const contentParts: any[] = [decisionPrompt];
        if (imagePart) {
            contentParts.push(imagePart);
        }

        const result = await decisionModel.generateContent(contentParts);
        const response = result.response;
        const responseText = response.text();

        // Extract token usage
        const usage = response.usageMetadata;
        const tokens = {
            input: usage?.promptTokenCount || 0,
            output: usage?.candidatesTokenCount || 0,
            cost: 0
        };

        // Calculate cost
        tokens.cost = CostEstimator.calculateCost(GEMINI_MODEL, tokens.input, tokens.output);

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
