# ---- Stage 1: build the React frontend ----
FROM node:20-alpine AS web
WORKDIR /web
COPY web/package.json ./
RUN npm install --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---- Stage 2: server runtime (serves the built frontend) ----
FROM node:20-alpine
WORKDIR /app/server
COPY server/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server/ ./
COPY --from=web /web/dist /app/web/dist
ENV PORT=8080
EXPOSE 8080
CMD ["node", "src/index.js"]
