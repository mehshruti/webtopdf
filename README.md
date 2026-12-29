# Vellum — Website & Photo to PDF Maker

A simple, clean full-stack web application built with **Next.js 15**, **React 19**, **PostgreSQL**, **Cheerio**, and **jsPDF** that turns public websites and uploaded photos into neat, downloadable PDF documents.

**Live Demo:** [vellum0.netlify.app](https://vellum0.netlify.app/)

![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-336791?style=flat&logo=postgresql&logoColor=white)
![jsPDF](https://img.shields.io/badge/PDF-jsPDF-c2553a?style=flat)

---

## Features

- **Website to PDF** — Paste any public website link to pull its main headings, paragraphs, lists, and photos into a clean PDF while removing navigation clutter and footnotes.
- **Photos to PDF** — Upload multiple **PNG, JPG, or WEBP** photos, reorder or remove them, and save them together as one multi-page PDF.
- **Live PDF Preview** — Preview your document on a clean paper layout before downloading or printing, with customizable **Page Size** (`A4` / `Letter`), **Layout** (`Portrait` / `Landscape`), **Spacing** (`Small` / `Normal` / `Wide`), **Text Style** (`Clean` / `Classic` / `Simple`), and optional page numbers.
- **User Accounts & Protected Access** — Visitors must **Sign Up / Sign In** before accessing Studio, loading website links, uploading photos, or viewing History/Profile. Includes salted `scrypt` password hashing, signed `httpOnly` session cookies, and a smooth **5-second redirect loader** after login/signup.
- **Saved History & Personal Settings** — View, search, filter (`All` / `Website` / `Photos`), and delete past PDFs; update profile details, avatar color, password, and default PDF settings stored in PostgreSQL.
- **Dashboard Summary** — Clean Home overview showing total PDFs, total pages, website vs. photo counts, layout mix, and quick actions.
- **Safe URL & Image Handling** — Server-side URL validation blocks local/private hosts, and image proxying fetches high-resolution assets safely while keeping natural aspect ratios.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, Custom CSS Design System (`src/app/globals.css`)
- **PDF Engine:** `jsPDF` (client-side multi-page PDF generation with image normalization)
- **Web Extraction:** `cheerio` (server-side HTML parsing & cleanup)
- **Database:** PostgreSQL (`pg`) with auto-created tables (`users`, `pdf_exports`) and local JSON fallback when `DATABASE_URL` is empty
- **Auth & Security:** Node `crypto` (`scrypt` password hashing, HMAC-SHA256 `httpOnly` cookies), SSRF URL guard

---

## Project Structure

```text
vellum/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── login/route.js
│   │   │   │   ├── logout/route.js
│   │   │   │   ├── me/route.js
│   │   │   │   └── register/route.js
│   │   │   ├── db/health/route.js
│   │   │   ├── exports/route.js
│   │   │   ├── fetch-url/route.js
│   │   │   ├── profile/route.js
│   │   │   └── proxy-image/route.js
│   │   ├── globals.css
│   │   ├── icon.svg
│   │   ├── layout.js
│   │   └── page.js
│   ├── components/
│   │   ├── AuthModals.jsx
│   │   └── WebToPdfStudio.jsx
│   └── lib/
│       ├── authStore.js
│       ├── db.js
│       ├── exportPdf.js
│       └── urlGuard.js
├── .env.example
├── .gitignore
├── jsconfig.json
├── next.config.mjs
├── package.json
├── schema.sql
└── README.md
```

---

## Getting Started

### Prerequisites

- **Node.js** 18+ (Node 20+ recommended)
- **npm**
- **PostgreSQL** database *(optional for quick local testing — falls back to local JSON if `DATABASE_URL` is left blank)*

### Installation & Local Run

```bash
# 1. Install dependencies
npm install

# 2. Create .env.local from .env.example and add your values
cp .env.example .env.local

# 3. Start development server
npm run dev -- -p 3010
```

Open [http://localhost:3010](http://localhost:3010) in your browser.

> **Windows PowerShell note:** If script policy blocks `npm.ps1`, use `npm.cmd install` and `npm.cmd run dev -- -p 3010`.

### Production Build

```bash
npm run build
npm run start -- -p 3010
```

---

## Environment Variables

Create a `.env.local` file in the project root (never commit this file):

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require
SESSION_SECRET=replace-with-a-long-random-secret-key
```

Tables (`users` and `pdf_exports`) are created automatically on the first request. You can also run `schema.sql` manually if preferred.

---

## Deployment (Netlify)

1. Push the repository to GitHub.
2. Import the repository in **Netlify** (Next.js is detected automatically).
3. Go to **Site configuration → Environment variables** and add:
   - `DATABASE_URL`
   - `SESSION_SECRET`
4. Trigger a deploy — your live Vellum app will run with full PostgreSQL persistence.

---

## Database Schema

- **`users`**: `id`, `name`, `email`, `password_hash`, `role`, `bio`, `accent`, `defaults` (`JSONB`), `created_at`
- **`pdf_exports`**: `id`, `user_id` (FK → `users.id`), `filename`, `mode`, `pages`, `page_size`, `source_url`, `created_at`

---

## Author

- **Shruti Kumari** — [GitHub](https://github.com/mehshruti) · [LinkedIn](https://www.linkedin.com/in/shruti-mehta-369329285/) · [Portfolio](https://shrutiportfolio0.netlify.app/)
