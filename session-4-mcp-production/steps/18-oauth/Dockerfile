FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src/ src/
COPY db/ db/

# The database lives on a volume. Docker copies the ownership of /data into a new named
# volume, so the unprivileged user can write to it.
RUN mkdir /data && chown node:node /data
VOLUME /data

ENV HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/practice.db
EXPOSE 3000

USER node
CMD ["node", "src/main.ts"]
