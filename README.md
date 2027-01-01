# The Amethyst Realm v1.2 — The Guardian Expansion
An original fantasy community Discord bot for Mama Bear's Server. It combines familiar adventures, virtual economy, opt-in activity stats, minigames, role rewards and selected staff features. It is independent of other bots. All shards are fictional and never redeemable for cash.

## Upgrade an existing deployment (recommended)
1. Keep your existing Discord application, Railway service, bot token, and attached /data volume. Do NOT create a separate service or delete the volume.
2. Upload these source files to the existing GitHub repository, replacing the corresponding files in the same root. Keep the original repository connected to Railway.
3. Leave GUILD_ID set to the original server ID. Add a variable GUILD_IDS containing the additional server ID(s), comma-separated. You may also include the original ID: duplicate IDs are ignored. The two variables form one allowlist.
4. Invite the same bot application to each additional server via its Guild Install link. A person authorized to install apps there must approve the invitation. Ensure bot and applications.commands scopes are included.
5. Redeploy the existing Railway service. Expect a separate “Realm commands registered for guild ...” log entry for each server. If one server has not accepted the invitation, other approved servers keep working.
6. Test /realm help in each server. Confirm /realm-admin is only accessible to intended staff. Data, activity, currency, role rewards, log channels, and giveaways are scoped by server ID; there is no cross-server economy.
Existing v1.0 database records are preserved; the schema and /data/realm.sqlite path are unchanged. Temporary sessions in memory expire on restart as before. No new Discord token or persistent volume is required.

## Railway setup (new installations)
1. Create a new Discord developer application named The Amethyst Realm. In Bot, reset/copy the token privately (never share it).
2. Create a new GitHub repository and upload the **contents** of this package, including package.json and railway.toml. Do not upload .env or node_modules.
3. In Railway create a service from the repository. Set variables DISCORD_TOKEN (your token), GUILD_ID (Discord server ID), DATA_DIR=/data. Attach a persistent volume mounted at /data. Use one replica with Node 22.13+.
4. In Discord Developer Portal Installation choose Guild Install, scopes bot and applications.commands. Grant View Channels, Send Messages, Embed Links, Read Message History. Manage Roles (only if using roles), Manage Channels (slow mode), Moderate Members (timeouts). Do not grant Administrator.
5. Invite it to your guild and deploy. Logs should show Realm online and commands registered. Commands register separately in each server allowed by GUILD_ID and GUILD_IDS. No privileged intent is required for existing features; optional security intents are documented below.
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
This is v1.2, not an exact reimplementation of another bot: no external website/dashboard, localization, automated raid detection, premium membership, status-based roles, advanced ban/evidence tools, or game-specific artwork. Staff commands supplement existing moderation bots.

## v1.2 — The Guardian Expansion (security)
Upgrade by uploading the contents of this archive to the existing GitHub repository. Preserve DISCORD_TOKEN, GUILD_ID, GUILD_IDS, DATA_DIR and the existing /data volume. New tables are additive; existing player balances, levels, inventories and server settings remain untouched. Both security modules start **off** per server to avoid conflicting with Watchtower. Only server owners may change protection, trusted-account lists, and locks; administrators may view status and incident logs.

### Permissions and optional Gateway intents
Give the bot View Audit Log for anti-nuke; for optional automatic anti-nuke role containment, grant Manage Roles and place it above roles it is authorized to manage. For optional automatic raid spam timeout, grant Moderate Members. No Administrator permission is necessary for the bot. In the private security channel give View Channel, Send Messages, Embed Links. For a manual channel lock the bot also needs Manage Roles there. Neither a bot nor its role can control the guild owner, managed roles, equal/higher roles, or every permission override.

For join burst detection, enable **Server Members Intent** in Discord Developer Portal > Bot, then add Railway variable SECURITY_MEMBER_INTENT=true. For identical message and invite link detection, enable **Message Content Intent** in the portal, then add SECURITY_CONTENT_INTENT=true. Leave either variable absent or false if that corresponding intent is not enabled. Unauthorized privileged intents can prevent the bot from connecting. Audit log events use the non-privileged Guild Moderation intent. Message-rate and mention monitoring can operate without the optional intents. No message text or audio is stored; the duplicate checker uses temporary in-memory hashes.

### Configure separately in each server
1. Create a private staff-only security alerts text channel (deny View Channel for @everyone; grant the bot access).
2. As server owner, run /realm-security setup channel:#security-alerts.
3. /realm-security antinuke mode:Alert only (recommended)
4. /realm-security antiraid mode:Alert only (recommended)
5. /realm-security status to check permissions and enabled intents. /realm-security logs lists recent incidents.
6. Use /realm-security thresholds if needed: audit=3 per 60 sec, joins=8 per 60 sec, spam=8 per 10 sec, mentions=8 by default. A new-account cluster is also detected when at least half the join threshold, minimum 3, are less than 24 hours old.
7. /realm-security whitelist action:Add member:ACCOUNT exempts deliberately trusted accounts. Owner and Realm itself are always exempt. Be careful: a trusted account cannot be automatically contained.
8. Only after reviewing normal traffic and avoiding conflict with other bots, optionally opt in to Automatic containment for each module.

### Responses and limitations
* Anti-nuke counts audit-log identified actions by executor: channel/role creation or deletion, bans/kicks, webhook creation/deletion, bot additions, server/role/member role/overwrite changes. Automatic role removal requires the configured threshold of **destructive** audit events by the same non-exempt actor. It removes only that actor's manageable privileged roles. It does not ban, kick, attempt to change the owner, grant permissions back automatically or restore deleted resources. Legitimate mass maintenance can trigger alerts; test in alert-only first.
* Anti-raid alerts on join surges, new-account clusters, message floods, mass mentions, duplicate text and Discord invite links (where intents are enabled). Invites and young accounts are not necessarily malicious. Automatic containment is a 5-minute timeout for sustained message flooding only, if the member is moderatable and not exempt. It never auto-bans or quarantines all new members.
* /realm-security lockdown channel:CHANNEL saves the existing @everyone Send Messages state then denies it in that single selected text channel. /realm-security unlock channel:CHANNEL restores the saved tri-state permission without changing other permissions. Explicit role/member permissions may bypass this lock. This is not a full-guild lockdown; do not lock access to support channels. Existing /realm-admin quarantine remains available for manually configured restricted roles.
* Alerts are persisted, scoped to each server, and rate limited. Detection windows are in memory and reset on restart. An unavailable private alert channel prevents delivery; records remain visible via /realm-security logs. No automatic URL reputation checking or full backup/restore. Never run two bots in automatic containment for the same event without testing, and whitelist only if appropriate.
* Local tests cover detection windows, deduplication, exemptions, per-guild incidents/settings, and restoration state. Test live Discord permission hierarchy and intents in a test guild before enabling automatic containment.

## v1.3 Ascension Expansion

Upgrade the existing GitHub repository with the files from this package; keep your existing Railway service, variables, and mounted /data volume. Startup adds new tables without replacing the existing player or security tables. The existing guild allowlist still applies. You do not need a second token.

### Member commands
- /realm rank: private graphical PNG with text and voice ranks, XP and progress bars (falls back to text without Attach Files).
- /realm evolution: view current familiar stage and next requirements.
- /realm evolve: upgrade your current familiar using adventure XP levels and virtual shards. Stages: Awakened (level 3, 50 shards), Radiant (level 6, 125), Ascended (level 10, 250).
- /realm quests: view daily quests, resetting at midnight UTC.
- /realm quest-claim: claim completed quests once per day.
- /realm achievements: view six cumulative achievements. Progress counts new actions after installing v1.3.
- /realm-rewards list and /realm-rewards sync: browse and collect eligible optional activity roles.

### Owner-only level rewards
Create a cosmetic role in Discord, place it below the bot, and leave all role permissions and channel permission grants off. The bot needs Manage Roles. Use /realm-rewards add with type Text or Voice, level, and role. Opted-in members get eligible roles when they earn XP or run /realm-rewards sync. /realm-rewards remove removes the rule, not already awarded roles.

### Owner-only structural backup and recovery
- /realm-backup create: manually save a snapshot of roles, categories and channels.
- /realm-backup list: obtain a saved ID.
- /realm-backup download id: privately export JSON, including permission metadata.
- /realm-backup preview id: review missing recoverable objects.
- /realm-backup restore id confirm:RECOVER: owner-confirmed recovery in batches of up to 15 attempts. Manage Roles and Manage Channels are required.
- /realm-backup delete id confirm:DELETE: deletes that snapshot only.

Snapshots are separate per server (up to ten), stored in the persistent volume. Keep downloaded copies outside Railway. This is not a backup of chat messages, bot data, members or role assignments, and it is not an automatic rollback. Recovery creates missing roles with no permissions and missing supported channels with @everyone denied View Channel. Existing channels and roles are never overwritten. Announcement channels recover as text; unsupported channel types are skipped. Server owners must review all permissions, hierarchy and assignments manually. Keep alert-only security settings until tested.

## v1.4 - Automatic server activity tracking

Upgrade the existing repository with this package, retain its Railway volume and variables, and wait for deployment. Automatic tracking defaults to OFF in every server until an administrator enables it.

- /realm-admin tracking enable channel: choose a member-visible text channel for a privacy notice. The bot sends the notice before enabling automatic tracking. If it cannot post, automatic tracking stays disabled. Manage Server permission is required.
- /realm-admin tracking status: show the default and counts of stored member preferences (not an entire guild member census).
- /realm-admin tracking disable: switch the automatic default off. Explicit opt-ins still track. XP is retained, and default-following members are hidden from the leaderboard while tracking is off.
- /realm tracking: select Opt in, Opt out and erase activity, Follow server default, or Check status. An individual opt-out always overrides automatic tracking and clears only activity statistics. Previously awarded cosmetic roles are not automatically removed.
- /realm rank and /realm leaderboard use the current effective tracking choice.

When enabled, eligible human members with no explicit preference earn XP automatically from future activity, including future joins. No member list fetch or backfill is required. Bots, AFK voice channels, deafened members and voice channels with fewer than two eligible humans remain excluded. No message bodies or audio recordings are stored by this tracking system.

**Migration privacy:** v1.3 did not distinguish an explicit opt-out from a member who never opted in; both had tracking=0. Existing records with that value are kept private during the one-time migration. Those members need to select Follow server default or Opt in once. New and previously unrecorded members automatically follow the server default. All other existing gameplay, XP, configuration and security records are retained.

Post the privacy notice in a channel members (including future members) can read. Keep activity rewards cosmetic, and do not make mental-health support access depend on rankings.

## v1.5 - Level celebrations

Create a text channel named #level-up-celebrations (and optionally #realm-rankings for rank commands). The bot must have View Channel and Send Messages in the celebration channel. Embed Links is optional; the bot falls back to plain text if unavailable.

- /realm-admin celebrations setup channel: choose the celebration channel; frequency: Every level + milestones or Milestones only; visibility: Members must opt in (recommended) or Automatic unless private. Manage Server is required. A privacy notice must post successfully before configuration is saved.
- /realm-admin celebrations status: view configuration.
- /realm-admin celebrations disable: stop announcements, retain XP and privacy preferences.
- /realm celebrations mode: Allow public celebrations, Keep celebrations private, Follow server default or Check status.

Text and voice levels are separate. Milestones are 5, 10, 20, 30 and 50. A single announcement groups all milestones crossed in an XP award; no historical levels are announced. No notification mentions are sent. Members who opt out of activity tracking cannot receive public celebrations. Private celebration preferences have no effect on tracked XP or reward roles. Automatic mode can be enabled separately per server; opt-in mode is recommended for support communities. Announcements are best effort and are not replayed after failures or restarts.

No changes to Railway variables, token or storage volume are needed.


## v1.6 - Graphic level-up notifications
Existing celebration settings remain unchanged. Give the bot Attach Files in the celebration channel; Embed Links is recommended. Every eligible celebration now includes an original amethyst PNG showing the newly reached level. Members can choose /realm celebrations mode:Share full public rank cards to also share their message and voice ranks, levels and XP progress. Existing public/default preferences show only the newly reached level, and private preferences still suppress all announcements. No historical announcements are replayed. Text-only announcements remain available if attachments are unavailable.


## v1.7 - Member rank lookup
Use /realm rank with an optional member. Omit it to view your own detailed rank card. Select a current human member to privately view their message and voice ranks and levels in this server. Other members' exact XP is shown only when they choose Share full public rank cards in /realm celebrations; raw message counts and voice minutes remain private to the member themselves. Members who opt out of activity tracking and those with no stored record cannot be looked up. Lookups never create records or share data across servers.
