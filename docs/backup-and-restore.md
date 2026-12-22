# Backup and restore

Back up your settings, saved signatures and images, and recent PDFs to a folder on your computer, to Telegram, or to both. Open it with **File > Backup and restore**.

![The backup dialog](images/backup.png)

## What is backed up

| Item                            | What it contains                                      |
| ------------------------------- | ----------------------------------------------------- |
| **Settings**                    | Light or dark mode, and whether recent files are kept |
| **Saved signatures and images** | The items you chose **Save for later** for            |
| **Recent PDFs**                 | The original PDFs in your recent list (up to 20)      |

Documents you have open but have not saved are not included. Use **Save PDF** for those. Your Telegram token and password are never put into a backup.

## Where it goes

- **A folder on this computer.** In Chrome and Edge on a computer, click **Choose folder** once. Backups are then written there without asking. Pick **Keep this many backups** to delete the oldest automatically. Other files in the folder are never touched. In other browsers and on phones, backups download as ZIP files instead.
- **Telegram.** Backups are sent to you by a bot that you create:
  1. In Telegram, open **@BotFather**, send `/newbot` and follow the steps. Copy the token.
  2. Send any message to your new bot.
  3. Find your chat ID, for example by messaging **@userinfobot**.
  4. Enter the token and chat ID, then click **Send test message**.

  The token and chat ID are stored only in this browser. Files go straight from your browser to Telegram. Telegram can store and read normal bot messages, so **set a password** for anything private. Telegram accepts files up to 50 MB. pdfeditor splits larger backups into several ZIP files and skips any single PDF over about 45 MB.

Choose both to do both. If one fails, the other still runs, and the dialog shows the result of each.

## Password

If you enter a password, the backup ZIP is encrypted with AES-256, and the names of your files are hidden too. Keep the password safe. Without it the backup can't be opened. The password is stored in this browser so automatic backups can use it.

## Automatic backup

Turn on **Back up automatically** and choose how often: every 15 minutes, every hour, every 6 hours or every day.

- It runs **only while pdfeditor is open** in a browser tab. A web page can't run when the browser is closed.
- A backup is skipped when nothing has changed since the last one.
- If a backup fails, for example when you are offline, it tries again within 15 minutes and shows a message.
- If the browser asks for permission to use your folder again, open **Backup and restore** and click **Back up now** to allow it.

Click **Back up now** at any time for an immediate backup.

## Restore

Click **Restore from file** and choose a backup ZIP. You can pick several, such as the parts of a split backup. If it has a password, type it in the password box first.

Restoring adds what is missing: it applies the saved light or dark mode, adds saved signatures and images you don't already have, and adds the recent PDFs. It never deletes anything.
