# SchoolOS

Mobile-only school management platform: one Expo Android APK (student, teacher, admin) and an Express API.

## Stack

- `apps/api` — Node.js, Express, TypeScript, Prisma, PostgreSQL
- `apps/mobile` — React Native, Expo, TypeScript
- Login: principal-assigned mobile number + OTP (no passwords, no public signup)

## Local setup

1. Start Postgres: `docker compose up -d db`
2. Copy env is already at `apps/api/.env` for local development
3. Install: `npm install`
4. Migrate + seed: `npm run db:migrate` then `npm run db:seed`
5. API: `npm run dev:api` (http://localhost:4000)
6. Mobile: `npm run dev:mobile`

Seed admin mobile: `+919999999999`. With `OTP_DEV_ECHO=true`, the OTP is returned in the request-OTP JSON and printed in the API logs.

## First principal

There is no public registration. The first ADMIN is created by seed (or later ops). That principal creates students/teachers and assigns their mobile numbers in the Admin shell.
