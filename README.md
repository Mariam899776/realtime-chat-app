# Pulse

A real-time chat app. Create an account, join rooms, and talk with other people instantly. Messages, presence and typing indicators travel over WebSockets, history is stored in SQLite.

![Pulse on desktop](docs/chat-desktop.png)

<p>
  <img src="docs/login.png" width="48%" alt="Login screen">
  <img src="docs/chat-mobile.png" width="22%" alt="Mobile layout">
</p>

## Features

- Sign up and log in (scrypt password hashing, hashed session tokens, 7-day sessions)
- Public rooms, with the ability to create new ones (they appear for everyone live)
- Instant delivery, optimistic sending (your message shows right away and is confirmed by the server)
- Online users list and "is typing..." indicators
- Unread badges for rooms you are not looking at
- Persistent history with pagination (`?before=<id>`)
- Automatic reconnect with exponential backoff and jitter, and a catch-up fetch after reconnecting
- Responsive layout (phone drawer for rooms)
- Admin page at `/admin`: first-run password (needs `ADMIN_SETUP_TOKEN`), stats, delete messages, rooms and users (changes show up live in open chats)

## Admin page

Open `/admin`. The first time, the password you type (10+ characters) becomes the admin password, and on a fresh deployment it is only accepted together with the `ADMIN_SETUP_TOKEN` environment variable, unless the request comes from the machine itself (a clone run locally), so nobody on the internet can claim the page before you do. After that, logins only ask for the password. It is stored hashed with scrypt, admin sessions last 8 hours and login attempts are rate limited. The page shows users, rooms, messages and 24-hour activity, and lets you delete a message, a room or a user. Deleted messages and rooms disappear from open chats immediately.

![Admin page](docs/admin.png)

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>vanilla JS] -- REST: auth, rooms, history --> E[Express]
  B <-- WebSocket: messages, presence, typing --> W[ws server]
  E --> D[(SQLite)]
  W --> D
  E --- W
```

- `server/app.js` holds the HTTP API and the WebSocket hub in one process, so a message is saved and broadcast in one place.
- REST is used for things that are requests (log in, list rooms, load history). The socket is used for things that are events (new message, someone typing, someone came online).
- The socket authenticates with its first message (`{type:"auth", token}`) instead of putting the token in the URL, so tokens do not end up in server logs. Unauthenticated sockets are closed after 10 seconds.

## Decisions worth explaining

| Decision | Why |
| --- | --- |
| SQLite (WAL mode) instead of Postgres | One process, so no network hop and no extra service. `better-sqlite3` is synchronous and fast. The trade-off is that you scale up one machine, not out. |
| Session tokens stored as SHA-256 hashes | A leaked database does not leak usable sessions. |
| Same cost for unknown users on login | Avoids revealing which usernames exist through timing. |
| `textContent` for all user text, plus a CSP header | Messages can never be parsed as HTML, so there is no stored XSS. |
| Server-side limits | 1000 characters per message, 10 messages per 10 seconds per socket, 4 KB max frame, 20 auth attempts per 5 minutes per IP. |
| Heartbeat (ping every 30 s) | Drops half-dead connections from sleeping phones, so the online list stays honest. |

## Run it

```bash
npm install
npm start          # http://localhost:3000
npm test           # 7 integration tests, real HTTP and WebSocket clients
```

Environment: `PORT` (default 3000), `DATA_DIR` (where `chat.db` lives, default `./data`).

## Tests

`test/chat.test.js` starts the real server on a random port and drives it with real HTTP and WebSocket clients. It covers registration rules, login and logout, room creation, live delivery between two users, presence, typing, history pagination, bad tokens, message length and rate limits.

## Load test

`node scripts/loadtest.js http://localhost:3000 200 12` opens 200 WebSocket clients in one room, each sending a message about every 2 seconds, and measures how long a message takes to come back to its sender after being saved and broadcast.

Measured on one laptop, single Node process: 200 connected clients, 969 messages sent, about 194,000 deliveries, 0 errors. Round trip median 1 ms, 95th percentile 6 ms, max 22 ms.

## Limits and what I would do next

- One process holds all connections. To go beyond one machine you would add Redis pub/sub (or Postgres `LISTEN/NOTIFY`) to fan messages out between instances, and move from SQLite to Postgres.
- Rooms are all public. Private rooms and direct messages need a membership table and a check on every send and history read.
- No password reset or email verification.

## Stack

Node.js, Express 5, `ws`, `better-sqlite3`, plain HTML, CSS and JavaScript (no build step).

## License

MIT

## Architecture

![Architecture](docs/architecture.png)

## How this was built

I chose the idea, wrote the requirements and decided what shipped.
An AI assistant wrote a large part of the code with me, including most of the first drafts.
I reviewed every file, ran the app and the tests, and fixed what broke.
When something did not match what I wanted, I changed it or had it redone.
The limits above are things I ran into while testing, not guesses.

## Running in a container

`Dockerfile` builds the app for any container host: it installs the dependencies, keeps the
database in `DATA_DIR` (default `/data`), seeds a small demo conversation when that database
is empty, and listens on `PORT` (7860, the port container hosts expect).

```bash
docker build -t pulse .
docker run -p 7860:7860 pulse
```

The seed is in `scripts/seed-demo.js` and only runs on an empty database, so a restart with
a fresh disk still opens on a chat with rooms and messages in it rather than an empty page.
