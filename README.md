# Stayfinder

Stayfinder is a stays-booking application split into an API gateway and four independently deployable Node.js services:

| Service | Responsibility | MongoDB collection |
| --- | --- | --- |
| `gateway` | Serves the React web app and routes API calls | — |
| `auth` | Registration, password hashing, JWT sign-in, and saved stays | `users` |
| `listings` | Listing catalog and search/filter queries | `listings` |
| `bookings` | Authenticated reservations and availability | `bookings` |
| `payments` | Razorpay order creation, signature checks, and capture | `payments` |

Services share one MongoDB database URL but own separate collections. User profiles and saved stays are persisted together in `users`. The API gateway is the only service the browser should call. Backend services also check the shared `SERVICE_SECRET` header.

Account registration stores user profiles in MongoDB; browsing stays does not require an account. Visitors can also submit a property without signing in. Valid host submissions are saved in the `hostapplications` collection and published immediately as bookable stays in `listings`.

## Run locally with Docker

1. Install Docker Desktop and Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Replace `JWT_SECRET` and `SERVICE_SECRET` with long, unique random values. Add Razorpay **test-mode** key ID and secret from the Razorpay dashboard.
4. Start the stack:

   ```sh
   docker compose up --build
   ```

5. Open [http://localhost:10000](http://localhost:10000).

By default, MongoDB runs in the Compose network with a persistent `mongo-data` volume. The listing service seeds the starter catalog into MongoDB on first startup. To use MongoDB Atlas with Docker Compose instead, set `ATLAS_MONGODB_URI` in `.env` to your Atlas connection string for the `stayfinder` database. In Atlas, create a database user and allow the machine running Docker in Network Access. Keep the URI private; URL-encode special characters in the database user's password. Existing local MongoDB data is not copied to Atlas automatically.

The React app is in `frontend/`; Vite builds static files into `dist/`, which the gateway serves. For frontend-only development, start the services with Docker Compose and run `npm run dev:frontend` in another terminal. Vite serves the React app and proxies `/api` requests to the local gateway on port 10000.

For running a service directly outside Docker, install dependencies with `npm install`, set the shared variables from `.env.example`, point `MONGODB_URI` at your MongoDB server, and run `npm start` for the gateway. Individual services start with `node services/<service>/index.js`; configure their upstream service URL variables as needed.

## Deploy the microservices to Render

1. Push the project to a GitHub repository.
2. In Render, choose **New → Blueprint** and select that repository. The included `render.yaml` provisions five web services plus shared application and payment environment-variable groups. The gateway builds the React app as part of its build command; the other services remain backend-only.
3. In the generated application environment group and payment-only environment group, set:
   - `MONGODB_URI`: MongoDB Atlas connection string for the `stayfinder` database. Configure Atlas Network Access to permit Render's outbound connections and URL-encode special characters in the database user's password.
   - `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`: Razorpay **test-mode** API keys. The payment service rejects live key IDs.
4. Deploy all services. Use the `stayfinder-gateway` URL for the website.

Render's free web instances may spin down while idle. The gateway routes to the separately deployed auth, listings, bookings, and payments services. Only the gateway URL belongs in the browser; backend routes require the shared service secret.

## Razorpay checkout

Property sample prices are in Indian rupees (INR). The browser opens Razorpay Checkout using the public test key ID; card details are handled by Razorpay, not this application. The payment service creates INR orders, verifies the checkout HMAC signature, checks the payment with Razorpay, captures an authorized payment, and marks the MongoDB booking confirmed. Pending reservations stop blocking dates after 15 minutes.

Guests must sign in before reserving. After payment is verified, Stayfinder opens the `/bookings` page with that account's reservations. The same page is available from the account menu.

For an end-to-end test, register an account and use Razorpay's published test card and UPI credentials. Test payments never move real money. Do not replace the required test keys with live keys; this project is a learning/demo implementation, not a production-ready payments or reservations system.

## API through the gateway

- `GET /health` — gateway health
- `GET /api/listings?q=Joshua&category=Desert&guests=2&minPrice=10000&maxPrice=50000` — search stays
- `GET /api/listings/:listingId` — retrieve a stay
- `POST /api/auth/register` — create an account
- `POST /api/auth/login` — obtain a two-hour bearer token
- `GET /api/auth/me` — current account
- `GET /api/auth/favorites` and `PUT /api/auth/favorites` — saved stays (bearer token required)
- `POST /api/host-applications` — publish a valid host property immediately (no account required)
- `POST /api/bookings` — create a pending booking and Razorpay order (bearer token required)
- `GET /api/bookings` — current account's bookings (bearer token required)
- `POST /api/payments/verify` — verify and capture a Razorpay checkout payment (bearer token required)

Run the focused checks with `npm test`. The Razorpay test key ID is public by design; keep the key secret, database URI, JWT secret, and service secret in environment variables only.
