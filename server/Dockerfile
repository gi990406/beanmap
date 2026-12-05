FROM node:22-alpine

WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node server ./server

ENV NODE_ENV=production
EXPOSE 8787
CMD ["node", "server/index.js"]
