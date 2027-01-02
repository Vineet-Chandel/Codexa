---
sidebar_position: 2
title: "Environment Variables"
description: "Every environment variable used by the CodeSarthi backend."
---

# Environment Variables

All variables are read from `Backend/.env` via `dotenv`. The table below lists every variable found in `Backend/.env.example` and the source files that consume them.

## Required variables

These must be set for the server to start and core features to work.

| Variable | Purpose | Example |
|----------|---------|---------|
| `DB_LINK` | MongoDB connection string | `mongodb+srv://user:pass@cluster.mongodb.net/codesarthi` |
| `JWT_SECRET` | Secret for signing JWT tokens | `a-random-64-character-string` |
| `REDIS_HOST` | Redis server hostname | `localhost` |
| `REDIS_PORT` | Redis server port | `6379` |
| `REDIS_PASSWORD` | Redis auth password | `your-redis-password` |
| `AT_FRONT` | Frontend URL (used in CORS, redirects) | `http://localhost:5173` |
| `AT_BACK` | Backend URL | `http://localhost:3000` |
| `CLOUD_NAME` | Cloudinary cloud name | `my-cloud` |
| `CLOUD_KEY` | Cloudinary API key | `123456789012345` |
| `CLOUD_SECRET` | Cloudinary API secret | `abcdefghijk` |
| `RESEND_API_KEY` | Resend email service API key | `re_abcdef123456` |
| `GEMINI_CHAT_API_KEY` | Gemini AI key for Shastra AI chatbot | `AIza...` |
| `GEMINI_VERIFICATION_ENGINE_API_KEY` | Gemini AI key for 3-agent verification | `AIza...` |
| `GROQ_API_KEY` | Groq API key for resume AI pipeline | `gsk_abc123` |
| `OAUTH_CLIENT` | Google OAuth 2.0 client ID | `123456.apps.googleusercontent.com` |
| `OAUTH_SECRET_KEY` | Google OAuth 2.0 client secret | `GOCSPX-abc123` |
| `GOOGLE_REDIRECT_URI` | Google OAuth callback URL | `http://localhost:3000/login/google/callback` |

## Optional variables

These enable additional features. The app starts without them, but related features will fail.

| Variable | Purpose | Default | Example |
|----------|---------|---------|---------|
| `PORT` | Express server port | `3000` | `3000` |
| `NODE_ENV` | Environment mode | `development` | `production` |
| `DB_HOST` | MongoDB host (alternative to DB_LINK) | — | `localhost` |
| `DB_CONNECTION_SECRET` | DB connection secret (alternative) | — | — |
| `REDIS_USERNAME` | Redis username | — | `default` |
| `AT_PORT` | API path prefix | — | `/api` |
| `AT_SYSTEM_API` | Production system URL | — | `https://codexa.in` |
| `EMAIL` | Nodemailer sender email (legacy) | — | `noreply@example.com` |
| `PASSWORD` | Nodemailer app password (legacy) | — | `app-password` |
| `RAZORPAY_KEY_ID` | Razorpay payment key ID | — | `rzp_test_abc123` |
| `RAZORPAY_SECRET` | Razorpay payment secret | — | `secret123` |
| `GROQ_DESCRIPTION_API_KEY` | Groq key for AI issue descriptions | — | `gsk_xyz789` |
| `GROQ_CONTRACT_API_KEY` | Groq key for contract generation | — | `gsk_xyz789` |
| `ELEVENLABS_API_KEY` | ElevenLabs text-to-speech API key | — | `sk_abc123` |
| `ELEVENLABS_ENGLISH_VOICE_ID` | English TTS voice ID | — | `voice-id` |
| `ELEVENLABS_HINDI_VOICE_ID` | Hindi TTS voice ID | — | `voice-id` |
| `ELEVENLABS_HINGLISH_VOICE_ID` | Hinglish TTS voice ID | — | `voice-id` |
| `ELEVENLABS_MODEL_ID` | ElevenLabs model | — | `eleven_flash_v2_5` |
| `GITHUB_APP_ID` | GitHub App ID | — | `123456` |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App RSA private key (PEM) | — | `-----BEGIN RSA PRIVATE KEY-----\n...` |
| `GITHUB_WEBHOOK_SECRET` | GitHub webhook signature secret | — | `webhook-secret` |
| `GITHUB_APP_SLUG` | GitHub App URL slug | — | `codexa-app` |

## Variable groups

### Database

`DB_LINK` is the primary connection string used by `configs/Database.js`. It calls `mongoose.connect(DB_LINK)` with `maxPoolSize: 10`.

### Redis

Two Redis clients exist:

1. **`redis` (node-redis)** — used in `configs/redis.js` for OTP storage and session caching. Connects with `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`.
2. **`ioredis`** — used in `configs/queue.js` for BullMQ job queues. Connects with the same variables.

### AI services

| Service | Variables | Used by |
|---------|----------|---------|
| Gemini (verification) | `GEMINI_VERIFICATION_ENGINE_API_KEY` | `services/verificationEngine.js` |
| Gemini (Shastra bot) | `GEMINI_CHAT_API_KEY` | `controllers/bot.controller.js` |
| Groq (resume) | `GROQ_API_KEY` | `routes/aiWork.js` |
| Groq (descriptions) | `GROQ_DESCRIPTION_API_KEY` | `services/description.service.js` |
| ElevenLabs (TTS) | `ELEVENLABS_API_KEY`, voice IDs, model ID | `services/elevenLabs.service.js` |

### Google OAuth

The OAuth flow uses `OAUTH_CLIENT`, `OAUTH_SECRET_KEY`, and `GOOGLE_REDIRECT_URI`. The callback URL must match what you configured in the Google Cloud Console.

- **Local development**: `http://localhost:3000/login/google/callback`
- **Production**: `https://codexa.in/login/google/callback`

### Frontend

The frontend uses a single environment variable:

| Variable | Purpose | Example |
|----------|---------|---------|
| `VITE_API_URL` | Backend API base URL | `http://localhost:3000` |

Set this in `Frontend/.env`.
