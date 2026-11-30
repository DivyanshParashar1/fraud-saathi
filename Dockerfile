# Zero npm dependencies: nothing to install, so the image builds offline and boots in seconds.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json ./
COPY server ./server
COPY public ./public
COPY kb ./kb
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/status || exit 1
CMD ["node", "server/index.js"]
