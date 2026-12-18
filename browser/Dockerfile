FROM mcr.microsoft.com/playwright:v1.50.0-noble
USER root
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends xvfb x11vnc fluxbox novnc websockify && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN mkdir -p /data/profiles
EXPOSE 4100 6080
CMD ["bash","./start.sh"]
