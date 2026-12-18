// Fills an empty database with a small demo conversation, so a visitor who opens the
// Space after a restart sees a chat with people in it rather than an empty room.
// It only runs when there are no messages yet, so it never duplicates anything.
const path = require('path');
const crypto = require('crypto');
const { openDb } = require('../server/db');
const { hashPassword } = require('../server/auth');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const db = openDb(path.join(dataDir, 'pulse.db'));

const existing = db.prepare('SELECT COUNT(*) c FROM messages').get().c;
if (existing > 0) {
  console.log('demo data already there, leaving it alone');
  process.exit(0);
}

const COLORS = ['#c084fc', '#f472b6', '#60a5fa'];
const people = ['mariam', 'omar', 'salma'];

const insertUser = db.prepare(
  'INSERT OR IGNORE INTO users (username, pass_hash, color, created_at) VALUES (?, ?, ?, ?)'
);
const findUser = db.prepare('SELECT id FROM users WHERE username = ?');
const findRoom = db.prepare('SELECT id FROM rooms WHERE name = ?');
const insertMessage = db.prepare(
  'INSERT INTO messages (room_id, user_id, text, created_at) VALUES (?, ?, ?, ?)'
);

const now = Date.now();
people.forEach((username, i) => {
  // The demo accounts are not meant to be signed into; the password is random.
  insertUser.run(username, hashPassword(crypto.randomBytes(24).toString('hex')), COLORS[i], now);
});

const script = [
  ['general', 'mariam', 'Does the history load for you after a reconnect?'],
  ['general', 'omar', 'Yes, it caught up on its own. No duplicates either.'],
  ['general', 'salma', 'Typing indicators are quick today.'],
  ['dev-talk', 'omar', 'Reconnect backoff is capped at 30 seconds, right?'],
  ['dev-talk', 'mariam', 'Right, with jitter so everyone does not reconnect at once.'],
  ['random', 'salma', 'Who is bringing coffee to the lab tomorrow?']
];

let t = now - 45 * 60 * 1000;
for (const [room, username, text] of script) {
  const roomId = findRoom.get(room)?.id;
  const userId = findUser.get(username)?.id;
  if (!roomId || !userId) continue;
  insertMessage.run(roomId, userId, text, t);
  t += 4 * 60 * 1000;
}

console.log('demo conversation seeded');
