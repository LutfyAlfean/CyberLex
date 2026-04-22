FROM node:20-bookworm-slim

ARG CYBERLEX_PLATFORM=all
ENV NODE_ENV=production     PUPPETEER_SKIP_DOWNLOAD=true

RUN apt-get update && apt-get install -y --no-install-recommends     chromium     nmap     ca-certificates     fonts-liberation     libasound2     libatk-bridge2.0-0     libatk1.0-0     libc6     libcairo2     libcups2     libdbus-1-3     libexpat1     libfontconfig1     libgbm1     libgcc1     libglib2.0-0     libgtk-3-0     libnspr4     libnss3     libpango-1.0-0     libpangocairo-1.0-0     libstdc++6     libx11-6     libx11-xcb1     libxcb1     libxcomposite1     libxcursor1     libxdamage1     libxext6     libxfixes3     libxi6     libxrandr2     libxrender1     libxss1     libxtst6     procps     xdg-utils && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN if [ "$CYBERLEX_PLATFORM" = "telegram" ] || [ "$CYBERLEX_PLATFORM" = "discord" ]; then       PUPPETEER_SKIP_DOWNLOAD=true npm ci --omit=dev --omit=optional --no-audit --no-fund --progress=false;     else       npm ci --omit=dev --no-audit --no-fund --progress=false;     fi
COPY . .
RUN mkdir -p logs

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
EXPOSE 3008
CMD ["node", "src/index.js"]
