# Apartment Society Manager

Residents, complaints and maintenance. A full-stack web app built by **Aariz Rafi**.

## Features
- Sign up / log in with hashed passwords (scrypt) and token sessions
- 3 linked data modules with create, read, update, delete and search
- Server-side validation (required fields, numbers, dates, emails, dropdown values, links between records)
- Dashboard with counts, totals and charts
- SQLite database with foreign keys, created automatically with demo data
- Responsive UI

## Tech stack
- **Backend:** Node.js (built-in `http`, `node:sqlite`, `crypto`) — no npm packages
- **Database:** SQLite
- **Frontend:** HTML, CSS, vanilla JavaScript

## Run it
Needs Node.js 22.5 or newer.

```bash
npm start
```

Open http://localhost:3000 and log in with the demo account `demo@example.com` / `demo1234`, or create your own.

## Data model
- **Residents**: `name` (required), `flat` (required), `phone` (required)
- **Complaints**: `resident` (required) → Resident, `issue` (required), `category` [Water/Electric/Security/Cleaning], `status` [Open/Fixed]
- **Maintenances**: `resident` (required) → Resident, `month` (required), `amount` (required), `paid` [Yes/No]

## API
All routes except auth need the header `Authorization: Bearer <token>`.

| Method | Route | What it does |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in, returns token |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Current user |
| GET | `/api/stats` | Dashboard numbers |
| GET | `/api/residents?q=` | List / search residents |
| GET | `/api/residents/:id` | Get one |
| POST | `/api/residents` | Create |
| PUT | `/api/residents/:id` | Update |
| DELETE | `/api/residents/:id` | Delete |
| GET | `/api/complaints?q=` | List / search complaints |
| GET | `/api/complaints/:id` | Get one |
| POST | `/api/complaints` | Create |
| PUT | `/api/complaints/:id` | Update |
| DELETE | `/api/complaints/:id` | Delete |
| GET | `/api/maintenances?q=` | List / search maintenances |
| GET | `/api/maintenances/:id` | Get one |
| POST | `/api/maintenances` | Create |
| PUT | `/api/maintenances/:id` | Update |
| DELETE | `/api/maintenances/:id` | Delete |

## Author
**Aariz Rafi** — © 2026 Aariz Rafi. All rights reserved. See `LICENSE`.
