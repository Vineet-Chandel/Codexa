---
sidebar_position: 3
title: "Docker Deploy"
description: "Deploy CodeSarthi with Docker Compose."
---

# Docker Deploy

This guide shows you how to deploy CodeSarthi using Docker Compose with NGINX as a reverse proxy.

## Prerequisites

- Docker Engine 20+
- Docker Compose v2+
- A domain name with DNS pointing to your server
- TLS certificate (Let's Encrypt recommended)

## Architecture

Docker Compose runs three services on a shared bridge network:

```mermaid
graph LR
    Internet -->|":443"| Nginx["NGINX<br/>reverse proxy"]
    Nginx -->|":80"| FE["Frontend<br/>Vite static build"]
    Nginx -->|":3000"| BE["Backend<br/>Express + WebSocket"]
    BE --> Mongo[(MongoDB<br/>external)]
    BE --> Redis[(Redis<br/>external)]
```

## 1. Configure environment

```bash
cd Backend
cp .env.example .env
```

Edit `.env` with production values. See [Environment Variables](../getting-started/environment-variables.md).

Key differences for production:

```env
NODE_ENV=production
AT_FRONT=https://yourdomain.com
AT_BACK=https://yourdomain.com
AT_SYSTEM_API=https://yourdomain.com
GOOGLE_REDIRECT_URI=https://yourdomain.com/login/google/callback
```

## 2. Set up TLS certificates

```bash
sudo certbot certonly --standalone -d yourdomain.com
```

Certificates are mounted read-only into the NGINX container via the volume mapping in `docker-compose.yml`:

```yaml
volumes:
  - /etc/letsencrypt:/etc/letsencrypt:ro
```

## 3. Build and run

```bash
docker compose up --build -d
```

This builds and starts three containers:

| Container | Image source | Exposed port | Purpose |
|-----------|-------------|-------------|---------|
| `nginx` | `./nginx/` | 80, 443 | Reverse proxy, TLS termination |
| `frontend` | `./Frontend/` | 80 (internal) | Vite static build served by a web server |
| `backend` | `./Backend/` | 3000 (internal) | Express API + WebSocket server |

## 4. Verify

```bash
# Check all containers are running
docker compose ps

# Check logs
docker compose logs -f backend
```

Expected output:

```
backend  | Server is running on port 3000
backend  | Database connected !
backend  | Redis Connected Successfully!
backend  | Starting Outbox Processor with interval 5000ms
```

## 5. NGINX configuration

The NGINX container at `./nginx/` handles:

- TLS termination (HTTP/2, TLS 1.2 + 1.3)
- Static file serving (`/` → frontend)
- API proxying (`/api/` → backend:3000)
- WebSocket upgrade (`/api/` with `Upgrade` header)
- OAuth routing (`/login/google/` → backend:3000)

## Docker Compose reference

```yaml
services:
  nginx:
    build:
      context: ./nginx
    container_name: nginx
    depends_on:
      - frontend
      - backend
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - /etc/letsencrypt:/etc/letsencrypt:ro
    restart: unless-stopped
    networks:
      - codexa-network

  frontend:
    build:
      context: ./Frontend
    container_name: frontend
    expose:
      - "80"
    restart: unless-stopped
    networks:
      - codexa-network

  backend:
    build:
      context: ./Backend
    container_name: backend
    env_file:
      - ./Backend/.env
    expose:
      - "3000"
    restart: unless-stopped
    networks:
      - codexa-network

networks:
  codexa-network:
    driver: bridge
```

## Updating

```bash
git pull
docker compose up --build -d
```

Docker Compose rebuilds only changed containers.
