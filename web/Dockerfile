FROM node:20-alpine AS build
WORKDIR /src
COPY package.json package-lock.json* ./
RUN npm ci || npm install
COPY . .
RUN npm run build

FROM alpine:3.20
WORKDIR /out
COPY --from=build /src/dist /out
CMD ["sh", "-c", "cp -r /out/* /web_dist/"]
