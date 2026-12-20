# =========================
# Build stage
# =========================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency files first for better Docker cache usage
COPY package*.json ./

# Install all dependencies because we need devDependencies to build
RUN npm ci --ignore-scripts

# Copy application source
COPY . .

# Build NestJS application
RUN npm run build


# =========================
# Production stage
# =========================
FROM node:22-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

# Copy dependency files
COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copy compiled application from builder
COPY --from=builder /app/dist ./dist

# Run as non-root user
USER node

EXPOSE 5000

CMD ["node", "dist/main.js"]
