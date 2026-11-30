FROM node:22-slim

# Apt ko non-interactive mode mein rakhein taake build hang na ho
ENV DEBIAN_FRONTEND=noninteractive

# Sirf zaroori packages install karein (curl aur ffmpeg)
RUN apt-get update && apt-get install -y \
    curl \
    ffmpeg \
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
