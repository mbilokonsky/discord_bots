# Discord AI Bots

A monorepo containing two Discord bots powered by different AI models, sharing common utilities and infrastructure.

## Bots

- **ClaudeBot** - Powered by Anthropic's Claude (Sonnet 4.5)
- **Gemmy** - Powered by Google's Gemini (3.0 Pro Preview)

Both bots feature:
- 🧠 Persistent memory via scratchpad
- 🖼️ Image processing and analysis
- 🔗 URL content fetching
- 💰 Token usage and cost tracking
- ⏱️ Live status logging with timing telemetry
- 🎯 Intelligent participation decisions (reply/react/ignore)

## Project Structure

```
bots/
├── common/                 # Shared utilities package
│   ├── src/
│   │   ├── logger.ts      # BotLogger with live spinners
│   │   ├── scratchpad.ts  # Persistent memory
│   │   ├── cost-estimator.ts
│   │   ├── image-processor.ts
│   │   └── discord-utils.ts
│   └── package.json
├── claude-discord-bot/    # Claude-powered bot
│   ├── src/
│   │   ├── index.ts
│   │   └── bot_config.ts
│   ├── data/              # Scratchpad storage
│   └── package.json
├── gemini-discord-bot/    # Gemini-powered bot
│   ├── src/
│   │   ├── index.ts
│   │   └── bot_config.ts
│   ├── data/              # Scratchpad storage
│   └── package.json
└── README.md
```

## Prerequisites

- Node.js 18+ (for native `fetch` support)
- npm or yarn
- Discord Bot Token(s)
- API Keys:
  - Anthropic API key (for ClaudeBot)
  - Google AI API key (for Gemmy)

## Setup

### 1. Install Dependencies

```bash
# Install common package dependencies
cd common
npm install
npm run build
cd ..

# Install ClaudeBot dependencies
cd claude-discord-bot
npm install
cd ..

# Install Gemmy dependencies
cd gemini-discord-bot
npm install
cd ..
```

### 2. Configure Environment Variables

Each bot needs its own `.env` file. Use the `.env.example` files as templates:

**ClaudeBot** (`claude-discord-bot/.env`):
```env
DISCORD_TOKEN=your_discord_bot_token
ANTHROPIC_API_KEY=your_anthropic_api_key
ALLOWED_CHANNEL_ID=optional_channel_id_to_restrict_bot
```

**Gemmy** (`gemini-discord-bot/.env`):
```env
DISCORD_TOKEN=your_discord_bot_token
GEMINI_API_KEY=your_google_ai_api_key
ALLOWED_CHANNEL_ID=optional_channel_id_to_restrict_bot
```

### 3. Create Discord Bots

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a new application for each bot
3. Navigate to "Bot" section and create a bot
4. Copy the bot token to your `.env` file
5. Enable these Privileged Gateway Intents:
   - Message Content Intent
   - Server Members Intent (optional)
6. Generate an invite URL:
   - Go to OAuth2 → URL Generator
   - Select scopes: `bot`
   - Select permissions: `Send Messages`, `Read Message History`, `Add Reactions`, `Attach Files`
   - Use the generated URL to invite the bot to your server

### 4. Get API Keys

**Anthropic (ClaudeBot):**
1. Sign up at [console.anthropic.com](https://console.anthropic.com)
2. Generate an API key
3. Add to `claude-discord-bot/.env`

**Google AI (Gemmy):**
1. Get an API key from [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Add to `gemini-discord-bot/.env`

## Running the Bots

Each bot can be run independently:

```bash
# Run ClaudeBot in development mode
cd claude-discord-bot
npm run dev

# Or in production mode
npm run build
npm start
```

```bash
# Run Gemmy in development mode
cd gemini-discord-bot
npm run dev

# Or in production mode
npm run build
npm start
```

**Running both simultaneously:**
```bash
# Terminal 1
cd claude-discord-bot && npm run dev

# Terminal 2
cd gemini-discord-bot && npm run dev
```

## Bot Configuration

Each bot's personality and behavior can be customized in `src/bot_config.ts`:

```typescript
export const botConfig: BotConfig = {
    name: 'BotName',
    personality: 'Description of personality...',
    systemPrompt: 'System instructions...',
    participationLevel: 'selective', // 'minimal' | 'selective' | 'active'
    maxResponseLength: 2000,
    maxBotReplyChain: 1,
    reactionThreshold: 0.3
};
```

## Features

### Persistent Memory (Scratchpad)
Bots can store and retrieve information across conversations:
- `set_scratchpad` - Store a note
- `get_scratchpad` - Retrieve a note
- `delete_scratchpad` - Remove a note
- `list_scratchpad` - View all notes

### URL Content Fetching
Bots can read web pages when users share links:
- Automatically extracts readable text from HTML
- Supports both HTML and plain text content
- Truncates long content (10,000 char limit)

### Image Processing
Both bots can analyze images attached to Discord messages:
- Supports: JPEG, PNG, GIF, WebP
- Automatically processes and includes in context

### Cost Tracking
Real-time token usage and cost estimation:
- Per-message costs
- Session totals
- Displayed in terminal logs

### Live Status Logging
Terminal shows real-time operation progress:
- Live-updating elapsed timers
- Sub-step duration tracking
- Parallel operation support
- Visual delimiters for clarity

## Development

### Building the Common Package

After making changes to `common/`:
```bash
cd common
npm run build
```

The bot packages will automatically pick up the changes.

### TypeScript Compilation

Each package has its own TypeScript configuration:
```bash
# Build a specific bot
cd claude-discord-bot
npm run build

# Or use watch mode during development
npm run dev
```

## Troubleshooting

**Bot not responding:**
- Check that the bot has proper permissions in Discord
- Verify the `ALLOWED_CHANNEL_ID` if set
- Check terminal logs for errors

**"Module not found" errors:**
- Rebuild the common package: `cd common && npm run build`
- Reinstall dependencies: `npm install`

**API errors:**
- Verify API keys are correct in `.env`
- Check API quota/billing status
- Review terminal logs for specific error messages

**Image processing fails:**
- Ensure image format is supported (JPEG, PNG, GIF, WebP)
- Check image URL is accessible
- Verify sufficient API quota for vision features

## Documentation

Additional documentation:
- [BOT_CONFIG_GUIDE.md](BOT_CONFIG_GUIDE.md) - Detailed bot configuration
- [COMMON_PACKAGE.md](COMMON_PACKAGE.md) - Shared utilities documentation
- [COST_TRACKING.md](COST_TRACKING.md) - Cost estimation details
- [MULTIMODAL_UPDATE.md](MULTIMODAL_UPDATE.md) - Image processing guide
- [REFACTOR_COMPLETE.md](REFACTOR_COMPLETE.md) - Architecture decisions

## License

MIT
