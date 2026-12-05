FROM node:20-alpine
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV PORT=3001
ENV DB_PATH=/app/data/arena.sqlite
EXPOSE 3001

CMD ["npm", "start"]
