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
5. API: `npm run dev:api` (listens on `0.0.0.0:4000`; health at http://localhost:4000/health)
6. Mobile: set `apps/mobile/.env` → `EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:4000` (not localhost on a physical phone), then `npm run dev:mobile`. Restart Expo with cache clear after changing that URL (`npx expo start -c` from `apps/mobile`).

### Institution background

Administrators upload a JPEG, PNG, or WebP (max 1.5 MB) from **Account**. The file is stored outside PostgreSQL. Default driver is local disk:

```
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=uploads/branding
```

`uploads/` is gitignored. Set `STORAGE_DRIVER=cloudinary` only after `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are configured. Those values are never sent to the app. Authenticated users load the image for their own school membership; other roles cannot change it.

### Demo accounts (DEVELOPMENT ONLY)

These mobiles are created by `npm run db:seed`. There are no passwords — use the normal OTP login. With `OTP_DEV_ECHO=true`, the OTP is returned in the request-OTP JSON and printed in the API logs.

| Role | Mobile | Name |
| --- | --- | --- |
| ADMIN | `+919999999999` | Principal |
| TEACHER | `+919999999997` | Demo Teacher |
| STUDENT | `+919999999998` | Demo Student |

The demo teacher is assigned to Grade 10-A (Mathematics) for academic year 2026-27. The demo student is enrolled in that section and has a small attendance history for smoke tests. Re-running the seed is idempotent.

## First principal

There is no public registration. The first ADMIN is created by seed (or later ops). That principal creates students/teachers and assigns their mobile numbers in the Admin shell.
