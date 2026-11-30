FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p uploads logs
ENV NODE_ENV=production
EXPOSE 4000
CMD ["npm", "start"]
