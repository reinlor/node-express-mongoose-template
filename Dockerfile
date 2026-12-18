FROM node:26-slim

RUN npm install -g pnpm

WORKDIR /home/node-express

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm build

RUN pnpm prune --prod

EXPOSE 5000

CMD ["pnpm", "start"]
