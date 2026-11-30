# Build from the repository root:  docker build -f server/Dockerfile -t jhalak-api .
FROM node:22-slim
WORKDIR /srv
COPY shared ./shared
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev
COPY server/src ./server/src
WORKDIR /srv/server
ENV NODE_ENV=production PORT=8080 DB_PATH=/data/jhalak.db
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.js"]
