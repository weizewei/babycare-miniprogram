FROM node:20-alpine

ENV NODE_ENV=production \
    PORT=80

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

EXPOSE 80

CMD ["node", "index.js"]
