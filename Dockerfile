FROM node:22-bookworm-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY server/data.js server/persistence.js ./server/
COPY --from=frontend-build /app/frontend/dist ./frontend/dist
EXPOSE 3000
USER node
CMD ["node", "server.js"]
