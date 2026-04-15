# 🚀 Deployment Guide
## Waroeng AI Assistant

---

## Prerequisites

- VPS Ubuntu 22.04 LTS (min 2 vCPU, 4GB RAM)
- Docker & Docker Compose installed
- Domain name + SSL (Let's Encrypt)
- Evolution API instance running
- OpenAI API key
- PostgreSQL 16 + Redis 7 (via Docker Compose)

---

## 1. Clone & Setup

```bash
git clone https://github.com/your-org/waroeng-ai-assistant.git
cd waroeng-ai-assistant

# Copy env template
cp .env.example .env
nano .env  # Fill in real credentials
```

---

## 2. Environment Variables (`.env`)

```env
PORT=3000
NODE_ENV=production
DATABASE_URL=postgresql://waroeng:CHANGE_THIS_PASSWORD@postgres:5432/waroeng_ai
REDIS_URL=redis://redis:6379
EVOLUTION_API_URL=https://your-evolution-api.com
EVOLUTION_API_KEY=your-real-evolution-api-key
EVOLUTION_INSTANCE_NAME=waroeng-official
OPENAI_API_KEY=sk-your-real-openai-key
LLM_MODEL=gpt-4o-mini
LLM_MAX_TOKENS=1024
LLM_TEMPERATURE=0.7
KASIR_REMINDER_INTERVAL_MS=60000
KASIR_MAX_REMINDERS=10
ESCALATION_PHONE=628xxxxxxxxxx
ADMIN_API_KEY=generate-a-strong-random-key-here
WA_VERIFY_TOKEN=generate-a-random-verify-token
```

> ⚠️ Generate secure keys: `openssl rand -hex 32`

---

## 3. Build & Start (Docker Compose)

```bash
# Start all services
docker compose up -d

# Check logs
docker compose logs -f app

# Run migrations
docker compose exec app npm run migrate

# Seed initial outlet data
docker compose exec app npm run seed
```

---

## 4. Nginx Configuration

Create `/etc/nginx/sites-available/waroeng-ai`:

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 30s;
        proxy_send_timeout 30s;
    }
}
```

```bash
# Enable site
ln -s /etc/nginx/sites-available/waroeng-ai /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

# SSL (Let's Encrypt)
certbot --nginx -d your-domain.com
```

---

## 5. Evolution API Webhook Setup

Configure Evolution API to send webhooks to:
```
POST https://your-domain.com/webhook/evolution
```

Set webhook events to: `MESSAGES_UPSERT`

The `apikey` header must match `EVOLUTION_API_KEY` in your `.env`.

---

## 6. Meta WhatsApp Cloud API Webhook (Optional)

If migrating to Meta's official API:
1. Go to Meta Business Suite → WhatsApp → Configuration
2. Set Webhook URL: `https://your-domain.com/webhook/meta`
3. Set Verify Token: value of `WA_VERIFY_TOKEN` in `.env`
4. Subscribe to: `messages`

---

## 7. Database Maintenance

```bash
# Manual backup
docker compose exec postgres pg_dump -U waroeng waroeng_ai > backup_$(date +%Y%m%d).sql

# Restore
cat backup.sql | docker compose exec -T postgres psql -U waroeng waroeng_ai
```

Automate with cron:
```cron
0 2 * * * cd /opt/waroeng-ai && docker compose exec postgres pg_dump -U waroeng waroeng_ai > /backups/waroeng_$(date +\%Y\%m\%d).sql
```

---

## 8. Health Check

```bash
curl https://your-domain.com/health
# Expected: {"status":"ok","service":"Waroeng AI Assistant",...}
```

---

## 9. Monitoring

```bash
# View real-time logs
docker compose logs -f app

# Check BullMQ queue stats (via Redis CLI)
docker compose exec redis redis-cli
> KEYS ratelimit:*    # Rate limit keys
> KEYS session:*      # Active sessions
```

---

## 10. Update / Redeploy

```bash
git pull origin main
docker compose build app
docker compose up -d app
docker compose logs -f app  # Watch for startup errors
```

---

## 11. Rollback

```bash
git log --oneline -5          # Find previous commit hash
git checkout <commit-hash>    # Or use a tagged version
docker compose build app && docker compose up -d app
```

---

## Troubleshooting

| Issue | Solution |
|---|---|
| App won't start | Check `docker compose logs app` — often missing env vars |
| DB connection error | Check `DATABASE_URL`, ensure postgres container is healthy |
| Redis error | Check `REDIS_URL`, ensure redis container is healthy |
| Webhook not receiving | Check HTTPS cert, Evolution API webhook URL config |
| Messages not sending | Check `EVOLUTION_API_KEY` and instance name |
| AI not responding | Check `OPENAI_API_KEY`, monitor OpenAI dashboard for rate limits |
