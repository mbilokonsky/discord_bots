# Claude Discord Bot

A Discord bot powered by Anthropic's Claude AI that acts as an ambient presence in your Discord channels, deciding when to participate in conversations.

## Features

- 🤖 Ambient AI presence - decides when to reply, react, or stay silent
- 🧠 Powered by Anthropic Claude (Claude 3.5 Sonnet by default)
- 👍 Can add emoji reactions to messages
- 📊 Tracks token usage per request and session totals
- 🎨 Beautiful colored console output
- 📝 Conversation context awareness
- ⚡ Built with TypeScript for type safety
- 🔄 Hot reload during development with nodemon

## Prerequisites

- Node.js (v18 or higher recommended)
- A Discord Bot Token ([Create one here](https://discord.com/developers/applications))
- An Anthropic API Key ([Get one here](https://console.anthropic.com/))

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   
   Then edit `.env` and add your credentials:
   - `DISCORD_TOKEN`: Your Discord bot token
   - `ANTHROPIC_API_KEY`: Your Anthropic API key
   - `CLAUDE_MODEL`: (Optional) Claude model to use
   - `ALLOWED_CHANNEL_ID`: (Optional) Restrict to specific channel

3. **Invite the bot to your Discord server:**
   
   Follow the same process as the Gemini bot - create an OAuth2 URL with bot permissions.

## Development

Run the bot in development mode with hot reload:

```bash
npm run dev
```

## Production

Build the TypeScript code:

```bash
npm run build
```

Run the compiled bot:

```bash
npm start
```

## How It Works

The bot observes all messages in the allowed channel and uses Claude to decide whether to:

- **Reply** - When it has something valuable to contribute
- **React** - Add an emoji reaction for acknowledgment
- **Ignore** - Stay silent (most of the time)

Each decision is logged with:
- The action taken
- The message content
- Claude's reasoning
- Token usage (per request and session total)

## Bot Configuration

Edit `src/bot_config.ts` to customize the bot's behavior:

```typescript
export const botConfig = {
    name: 'ClaudeBot',                          // Bot's identity
    personality: 'thoughtful, precise, and insightful',
    systemPrompt: '...',                        // Full personality description
    participationLevel: 'selective',            // How often to participate
    maxResponseLength: 500,                     // Preferred response length
    formality: 'balanced',                      // Communication style
    verbosity: 'balanced',                      // Response detail level
};
```

The bot knows its own name and will respond when mentioned by name or @mention.

## Available Models

- `claude-3-5-sonnet-20241022` - Most capable, balanced (default)
- `claude-3-5-haiku-20241022` - Fastest, most cost-effective
- `claude-3-opus-20240229` - Most powerful (if you have access)

## Project Structure

```
claude-discord-bot/
├── src/
│   ├── index.ts          # Main bot entry point
│   └── bot_config.ts     # Bot personality and behavior configuration
├── dist/                 # Compiled JavaScript (generated)
├── .env                  # Environment variables (not in git)
├── .env.example          # Environment template
├── tsconfig.json         # TypeScript configuration
├── package.json          # Project dependencies
└── README.md            # This file
```

## Technologies Used

- [Discord.js](https://discord.js.org/) - Discord API wrapper
- [Anthropic SDK](https://www.npmjs.com/package/@anthropic-ai/sdk) - Claude AI SDK
- [TypeScript](https://www.typescriptlang.org/) - Type-safe JavaScript
- [Chalk](https://www.npmjs.com/package/chalk) - Terminal colors
- [dotenv](https://www.npmjs.com/package/dotenv) - Environment variable management

## License

ISC
