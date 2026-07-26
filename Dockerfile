# Web app image: builds frontend (Vite) + backend (tsc), ships a slim runtime
# that serves frontend/dist + /api/* on $PORT (8080). Build from the repo root:
#   gcloud builds submit . --ignore-file=.gcloudignore.web --tag <image>

# --- frontend build ----------------------------------------------------------
FROM node:22-slim AS frontend-build
WORKDIR /app
COPY package.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
RUN npm install --workspace=frontend
COPY frontend/ frontend/
RUN npm run build --workspace=frontend

# --- backend build (needs dev deps for tsc) -----------------------------------
FROM node:22-slim AS backend-build
WORKDIR /app
COPY package.json ./
COPY backend/package.json backend/
RUN npm install --workspace=backend
COPY backend/ backend/
RUN npm run build --workspace=backend

# --- runtime -------------------------------------------------------------------
FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY backend/package.json backend/
RUN npm install --workspace=backend --omit=dev
COPY --from=backend-build /app/backend/dist backend/dist
COPY --from=frontend-build /app/frontend/dist frontend/dist

ENV PORT=8080
EXPOSE 8080
# Heap is set via NODE_OPTIONS on the service (e.g. --max-old-space-size=7168)
# so the same image runs on any instance size.
CMD ["node", "backend/dist/index.js"]
