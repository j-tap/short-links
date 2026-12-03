# Закреплённый патч-релиз: обновлять осознанно, а не при каждой сборке
FROM node:22.23.5-alpine

WORKDIR /app

# Сначала только манифесты: слой с зависимостями кешируется, пока они не меняются
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/releases ./.yarn/releases

# --immutable: ставится ровно то, что в yarn.lock, без тихих обновлений при сборке.
# focus --production: dev-зависимости (nodemon) в боевой образ не попадают
RUN yarn install --immutable \
    && yarn workspaces focus --production \
    && yarn cache clean

# Только код. .env в образ не попадает: переменные приходят через env_file в compose
COPY src ./src

EXPOSE 3000

CMD ["node", "src/index.mjs"]
