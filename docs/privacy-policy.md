# Starcaller — Privacy Policy

*Last updated: December 3, 2026*

Starcaller ("the bot") is a Discord bot made for the **Into the Stars** Free Company community in *Final Fantasy XIV*. This policy explains what information the bot handles, why, and what it keeps.

**In short:** Starcaller does not store messages or personal data. The only thing it saves is which channels each feature should use.

## 1. Information the bot stores

| What | Why | Where | How long |
|---|---|---|---|
| Channel IDs chosen with `/config` (for example, which channel receives news) | To post announcements in the right place | A configuration file on the bot's server | Until changed with `/config clear` or the bot is removed |

Channel IDs are Discord identifiers for channels. They are not personal data.

## 2. Information the bot processes but does not store

To work, the bot temporarily handles some information that Discord provides. None of it is written to disk or kept after it is used.

- **Command usage:** when you use a slash command, Discord sends the bot your user ID, username and the options you typed. They are used only to answer that command (for example, `/roll` shows your username next to the result).
- **Server member list:** the bot keeps the member list in memory to show the number of members in its status and to send welcome messages. Memory is cleared whenever the bot restarts.
- **New members:** when someone joins, the bot uses their username and avatar to post a welcome message.
- **Spoiler roles:** when you press a role button, the bot adds or removes that role on your Discord account.
- **Character lookups:** `/perfil` sends the character name and world you type to the official *Final Fantasy XIV* Lodestone to fetch that character's **public** profile. Results are shown in Discord and not saved.

The bot does **not** read the content of messages in your server.

## 3. Third-party services

The bot relies on these services. Each has its own privacy policy.

- **Discord:** the platform the bot runs on.
- **Fly.io:** hosts the bot (servers in London, United Kingdom). Fly.io may keep technical logs, such as error messages, for a limited time.
- **The Lodestone (Square Enix):** public character profiles and official news.
- **lodestonenews.com:** news and server status feed.
- **fashionreportxiv.com:** weekly Fashion Report data.

Starcaller only **reads** public information from these sites. It does not send them any data about you, except the character name you search for with `/perfil`, which goes to the Lodestone.

## 4. Sharing and selling

Your information is never sold, rented or shared for advertising or any other purpose.

## 5. Your choices

- You can stop using the bot's commands at any time.
- Server administrators can remove saved channel settings with `/config clear`, or remove the bot from the server, which stops all processing.
- To ask about or request removal of any information related to you, contact the developer (see below).

## 6. Children

Starcaller follows Discord's age requirements. It does not knowingly collect information from anyone under the minimum age allowed by Discord's Terms of Service.

## 7. Changes to this policy

If the bot starts handling information differently, this page will be updated and the date at the top will change.

## 8. Contact

Questions about this policy: contact the developer on Discord (**betta.sa**) or in the Into the Stars Discord server.

---

*Starcaller is a fan project and is not affiliated with or endorsed by Square Enix. FINAL FANTASY is a registered trademark of Square Enix Holdings Co., Ltd.*
