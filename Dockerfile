# Hugging Face Spaces runs this image and expects the app on port 7860.
FROM node:22-slim

ENV NODE_ENV=production
ENV PORT=7860
ENV DATA_DIR=/data

WORKDIR /app

# Build tools only if better-sqlite3 has no prebuilt binary for this platform.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

RUN mkdir -p /data && chown -R node:node /data /app

# Spaces runs containers as an unprivileged user.
USER node

EXPOSE 7860

# Seed the demo conversation when the disk is empty, then start the server.
CMD ["sh", "-c", "node scripts/seed-demo.js && node server/index.js"]
