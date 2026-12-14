FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

ARG PUBLIC_API_BASE_URL=https://ma-api.andr3dav1d.dev
ENV PUBLIC_API_BASE_URL=${PUBLIC_API_BASE_URL}

ARG PUBLIC_MAINTENANCE_MODE=false
ENV PUBLIC_MAINTENANCE_MODE=${PUBLIC_MAINTENANCE_MODE}

ARG PUBLIC_MAINTENANCE_EMAIL=
ENV PUBLIC_MAINTENANCE_EMAIL=${PUBLIC_MAINTENANCE_EMAIL}

COPY . .
RUN npm run build

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
