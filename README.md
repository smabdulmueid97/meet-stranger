# Meet Stranger

Anonymous text chat with 1 stranger at a time.

Live app: https://2stranger.meet.nemonit.com

## How it works

1. Add your gender and your country before you start.
2. Confirm you are 18 or older.
3. First check is opposite gender, same country first. If none is found in under 1 second, match opens to anyone active waiting.
4. A waiting person from your country gets matched first.
5. Press Skip any time to find a new stranger.

## Rules in code

Chat is text only, with a 500 character limit per message.
Links are blocked in the browser and again on the server.
Email addresses are blocked by the same link check.
There is no account, no photo upload and no video.
Messages live only in browser memory and server memory during the chat.
Refresh clears the chat, and the server writes no chat history to storage.
Gender and country are self declared, so the app cannot prove either one.
Report ends the current chat, blocks a rematch in the same session, and stores no report record.

## Run locally

```bash
npm install
npm test
npm run dev
```

Open the local address Wrangler prints.
Open 2 browser windows, pick opposite genders, then start both chats.

## Deploy on Cloudflare

```bash
npx wrangler login
npm run deploy
```

The deploy uses 1 Worker, 1 Durable Object class and static files from the public folder.
No database is used, and no chat table exists to leak later.

## Layout

`public` holds the page, style and browser code.
`src/worker.js` holds WebSocket matching and message relay.
`src/rules.js` holds gender matching and link blocking.
`test/rules.test.js` holds 8 tests for matching and link rules.

## Limits

A public chat app needs active moderation before it grows.
This first version has link blocking, Skip and Report, but no ban system.
Add rate limits and a moderation plan before public promotion.

## Licence

MIT
