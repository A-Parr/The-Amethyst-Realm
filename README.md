# The Amethyst Realm v1.0
An original fantasy community Discord bot for Mama Bear's Server. It combines familiar adventures, virtual economy, opt-in activity stats, minigames, role rewards and selected staff features. It is independent of other bots. All shards are fictional and never redeemable for cash.

## Railway setup
1. Create a new Discord developer application named The Amethyst Realm. In Bot, reset/copy the token privately (never share it).
2. Create a new GitHub repository and upload the **contents** of this package, including package.json and railway.toml. Do not upload .env or node_modules.
3. In Railway create a service from the repository. Set variables DISCORD_TOKEN (your token), GUILD_ID (Discord server ID), DATA_DIR=/data. Attach a persistent volume mounted at /data. Use one replica with Node 22.13+.
4. In Discord Developer Portal Installation choose Guild Install, scopes bot and applications.commands. Grant View Channels, Send Messages, Embed Links, Read Message History. Manage Roles (only if using roles), Manage Channels (slow mode), Moderate Members (timeouts). Do not grant Administrator.
5. Invite it to your guild and deploy. Logs should show Realm online and commands registered. Commands register to GUILD_ID only. No privileged intent is required; message contents are not read.
6. For role features, put the bot above only the intended low-privilege roles. Configure temporary and quarantine roles yourself before using the commands. Quarantine only assigns the specified role; Discord channel overrides and remaining roles determine actual access. Test the role with a test account first. Never use roles granting access to staff-only or private areas as market rewards.
7. If desired, configure an existing private text channel using /realm-admin log-channel. Keep case records and the SQLite database restricted to authorized staff.
8. Do not run this bot's moderation/giveaway workflows against an existing giveaway or cases created by your other bots. They are independent.

## Members
All commands are slash commands with autocomplete suggestions from Discord.
- /realm help, familiar, profile, explore, rest, daily, wallet
- /realm gift (virtual shard transfer), merchant, buy, use, inventory
- /realm market and redeem (staff-created role rewards)
- /realm tracking (explicit opt-in, or opt-out with activity deletion); rank; leaderboard
- /realm duel (another member can accept or decline; no wager)
- /realm-play number, memory, minefield, typing, three (three-in-a-row against the bot)

Five original familiars, five exploration locations, level progression, three merchant items, daily refresh, and cooldowns. Activity levels and adventure levels are separate. Rankings are limited to opted-in members; no content is stored. Voice XP requires at least two non-deaf human participants in the same non-AFK channel. Game sessions are temporary and expire after two minutes or a restart. The typing game is a copy-the-phrase exercise, not a timed typing speed benchmark. Friendly contests are chance-based; no combat simulation or real-money stakes.

## Staff
Manage Server is required to access staff commands. Additional Discord permissions apply for role/timeout/slowmode commands.
- /realm-admin xp-rate and shards
- /realm-admin market-add, market-remove
- /realm-admin log-channel, warn (private record only), cases, timeout, slowmode
- /realm-admin temp-role, quarantine, release
- /realm-admin giveaway, giveaway-list, giveaway-end, giveaway-reroll, giveaway-cancel
Giveaway entry uses a persistent enter/leave button. The bot checks membership and any required role at entry and draw. Reroll excludes the immediately preceding winner(s). Scheduled tasks run roughly once a minute; restart resumes jobs from SQLite. Giving temporary roles requires the bot to manage the role; deleting or editing the role elsewhere can affect expiration.

## Privacy / boundaries
Participation in activity ranking is voluntary and starts disabled. Opt-in records counts, text XP (at most once/minute), voice minutes and voice XP. It does not store message bodies or voice recordings. Opting out clears activity totals. Gameplay data and staff case records remain separate. For a peer-support community, avoid linking care, access to support, or staff selection to activity scores. This package limits automatic role assignment to non-privileged roles, but server admins must check channel permission overrides manually.

## Local checks
Run npm install, npm test, npm run check. Copy .env.example to .env for local testing. Run npm start after configuring Discord. Never commit .env.
Core automated checks cover economy, cooldowns, opt-in activity and duration parsing. Discord connection, permissions, live interaction behavior, and actual Railway volume mounting need a real test guild and deployment.

## Scope
This is v1.0, not an exact reimplementation of another bot: no external website/dashboard, localization, automated raid detection, premium membership, status-based roles, advanced ban/evidence tools, or game-specific artwork. Staff commands supplement existing moderation bots.
