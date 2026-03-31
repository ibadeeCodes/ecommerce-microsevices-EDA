# Stage 1: Build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./

# Install ALL dependencies (including dev)
RUN npm install

COPY . .

# Build the app
RUN npm run build

# Production stage
FROM node:20-alpine
WORKDIR /app

# Install Bash so wait-for-it.sh works
RUN apk add --no-cache bash

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

# Copy wait-for-it.sh
COPY wait-for-it.sh /wait-for-it.sh
RUN chmod +x /wait-for-it.sh

EXPOSE 3000

# Run DB + Kafka wait before starting app
CMD /bin/sh -c "/wait-for-it.sh order-db:5432 --timeout=60 --strict -- /wait-for-it.sh kafka:29092 --timeout=60 --strict -- node dist/main.js"