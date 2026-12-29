# Bechedaw.com Server

REST API for Bechedaw.com, a community marketplace for buying and selling pre-owned goods in Bangladesh. It handles listings, seller approval, orders, Stripe payments, reviews, analytics and the AI assistant.

- **Live API:** https://bechedaw-market-api.vercel.app
- **Client repository:** https://github.com/zibon07/bechedaw-client

## Features

- Role-based access for buyers, sellers and admins, checked against the database on every request
- JWTs issued by BetterAuth in the client and verified here through JWKS
- Listings with search, filters, sorting, pagination and admin approval
- Seller applications, approval, suspension and account bans. The public demo accounts are protected from bans and role changes
- Orders with a status history, delivery confirmation and refund requests
- Stripe Checkout with prices read from the database, server-side verification, retry and refunds, and protection against double payment
- One review per delivered order, with seller ratings
- Dashboard analytics built with MongoDB aggregation
- Bechedaw Assistant: Google Gemini searching only approved listings, with login and message limits
- Private chat between buyer and seller about a listing, with unread counts
- Notifications and wishlist, with an alert when a saved item gets cheaper

## Run locally

Requires Node.js 22 or newer and a MongoDB database.

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the values
3. `npm run dev`, then open http://localhost:8000
4. Optional demo data: start the client too, then run `npm run seed`

## Structure

```
server.js          entry point
src/app.js         middleware and routes
src/config/        database, indexes, Stripe, Gemini
src/middleware/    authentication, roles, errors, rate limits
src/module/<name>/ model (database), controller (request logic), route
src/utils/         validation, pagination, notifications
scripts/           demo data
```

## Main routes

| Route | Purpose |
| --- | --- |
| `/users` | Profile, user search, ban, promote |
| `/categories` | Categories |
| `/listings` | Public search, seller listings, admin moderation |
| `/seller-applications` | Seller requests and approval |
| `/orders` | Orders, shipping, delivery, refund requests |
| `/payments` | Checkout, verification, history, refunds |
| `/reviews` | Reviews and seller ratings |
| `/analytics` | Buyer, seller and admin statistics |
| `/assistant` | AI assistant |
| `/conversations` | Buyer and seller messages |
| `/notifications`, `/wishlist` | Notifications and saved items |

## npm packages

express, mongodb, jose, stripe, @google/genai, cors, dotenv, express-rate-limit, nodemon, eslint

## Deployment

Hosted on Vercel. Every push to `main` is deployed automatically. Set the variables from `.env.example` in the Vercel project, with `CLIENT_URL` as the website address.
