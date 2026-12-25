# fluxer-stickerbot
A basic fluxerjs bot for uploading and managing sticker packs

## Dependencies
Nodejs v22.23.3 or up

pnpm 12.25.1 or up

npm 10.9.9 or up

fluxerjs

express

uid

ws

## Installation
```bash
git clone https://github.com/aj10017/fluxer-stickerbot
cd fluxer-stickerbot
pnpm install
```
## Usage
```
nodejs app.js
```
For persistence pm2 can be used to keep the server alive.
```bash
npm install pm2
pm2 start app.js
```
### Retrieve a fluxer bot token
Create a new bot in the fluxer client and retrieve the bot token. Set it under ``const FLUXER_BOT_TOKEN=""`` in app.js.

### Start the bot
Start the bot using one of the two listed methods from above, and invite it to your server by generating a OAuth2 URL in the fluxer bot settings. The bot should have guild scope selected.

### Assigning permissions to the bot
Create a new role in the guild for the bot, and give it permission to create and manage emojis & stickers.

### Adding sticker packs
create a custom sticker pack, or export one from a popular chat app (such as telegram). Place the folder of stickers under the ``./stickers/`` folder.
Fluxer has a file size limit of 512kb per image, so resize or compress if needed.

**Ensure each file follows the format of ``filename-ID``, for example ``example-001.png``. Files that do not follow this format will not be parsed.**

### Using the web ui to rename stickers prior to uploading to the guild
Stickers are by default uploaded and named with their file name. If you would like to set a custom name, you can use the web ui located at port 8080 of the server running the bot.
If you are running the bot on your local machine, this is located at ``http://localhost:8080``

First, set a secure key under ``const authkey = "";`` in app.js

Navigate to the server webpage, and enter the key to authenticate. A list of sticker packs and a preview of the pack will be displayed.
Select the desired sticker pack, and then edit the name of each sticker. Emojis are supported in this field if you would like to search by emoji.
Stickers are also tagged by default with the sticker pack name to allow searching by pack as well. Once the changes are made, click ``Submit`` to send the metadata to the server.

### Usage in Fluxer

Use ``!list`` to list the available sticker packs.

Use ``!sync <sticker pack>`` to upload a specific sticker pack, or ``!sync`` to upload all sticker packs.
the ``!sync`` command will also update metadata on existing stickers rather than uploading duplicates if they already exist on the guild.

Use ``!wipe`` to delete ALL stickers from the guild. This will delete ALL stickers! including those NOT in sticker packs managed by this application.

## Reporting bugs
Please include crash logs and steps to reproduce in your issue.

## Contributing
Please do NOT submit LLM generated or assisted PR's. Feel free to fork this instead. I'm not a seasoned developer so I may or may not accept your PR depending on my ability to review it.
