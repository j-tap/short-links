FROM node:22.23.5-alpine

WORKDIR /app

COPY . .

RUN yarn install

EXPOSE 3000

CMD ["node", "src/index.mjs"]
