FROM node:22-slim

# Zaroori system packages (curl, ffmpeg, libvips, build tools)
RUN apt-get update && apt-get install -y \
    curl \
    ffmpeg \
    libvips-dev \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependencies install karein
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Baqi code copy karein
COPY . .

# Data aur session folders create karein
RUN mkdir -p /app/data /app/session

# Start command
CMD ["node", "index.js"]
