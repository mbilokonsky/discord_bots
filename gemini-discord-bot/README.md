# Gemini Discord Bot

A Discord bot powered by Google's Gemini AI that acts as an ambient presence in your Discord channels, deciding when to participate in conversations.

## Features

- 🤖 Ambient AI presence - decides when to reply, react, or stay silent
- 🧠 Powered by Google Gemini AI (gemini-2.5-flash by default)
- 👍 Can add emoji reactions to messages
- 📊 Tracks token usage per request and session totals
- 🎨 Beautiful colored console output
- 📝 Conversation context awareness
- ⚙️ Configurable personality and behavior via `bot_config.ts`
- ⚡ Built with TypeScript for type safety
- 🔄 Hot reload during development with nodemon

## Prerequisites

- Node.js (v18 or higher recommended)
- A Discord Bot Token ([Create one here](https://discord.com/developers/applications))
- A Google Gemini API Key ([Get one here](https://makersuite.google.com/app/apikey))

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
   - `GEMINI_API_KEY`: Your Google Gemini API key
   - `GEMINI_MODEL`: (Optional) Gemini model to use
   - `ALLOWED_CHANNEL_ID`: (Optional) Restrict to specific channel

3. **Customize bot personality (optional):**
   
   Edit `src/bot_config.ts` to customize:
   - Bot name and personality
   - System prompt and behavior
   - Participation level
   - Response preferences

4. **Invite the bot to your Discord server:**
   
   Go to the Discord Developer Portal, select your application, and generate an OAuth2 URL with the following:
   - Scopes: `bot`
   - Bot Permissions: `Send Messages`, `Read Messages/View Channels`, `Read Message History`, `Add Reactions`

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

The bot observes all messages in the allowed channel and uses Gemini to decide whether to:

- **Reply** - When it has something valuable to contribute
- **React** - Add an emoji reaction for acknowledgment
- **Ignore** - Stay silent (most of the time)

Each decision is logged with the action taken, reasoning, and token usage.

## Bot Configuration

Edit `src/bot_config.ts` to customize the bot's behavior:

```typescript
export const botConfig = {
    name: 'Gemmy',                              // Bot's identity
    personality: 'curious, helpful, and enthusiastic',
    systemPrompt: '...',                        // Full personality description
    participationLevel: 'selective',            // How often to participate
    maxResponseLength: 500,                     // Preferred response length
    formality: 'casual',                        // Communication style
    verbosity: 'concise',                       // Response detail level
};
```

## Project Structure

```
gemini-discord-bot/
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
- [Google Generative AI](https://www.npmjs.com/package/@google/generative-ai) - Gemini AI SDK
- [TypeScript](https://www.typescriptlang.org/) - Type-safe JavaScript
- [dotenv](https://www.npmjs.com/package/dotenv) - Environment variable management

## License

ISC
