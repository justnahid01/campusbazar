# CampusBazar (MERN)

A verified campus marketplace, piloting at **JUST (Jashore University of Science and Technology)**.

**Stack:** MongoDB · Express · React · Node.js (all TypeScript)
- `frontend/` – React + Vite + Tailwind
- `backend/` – Express API + Mongoose (MongoDB)
- Own login (email + password, JWT). **No Google login, no Supabase, no PostgreSQL.**
- Photos are stored inside MongoDB (GridFS). No other storage service is needed.

---

## 1. Get a MongoDB database (pick ONE)

**Option A – MongoDB Atlas (free, online, easiest to share)**
1. Make an account at https://www.mongodb.com/cloud/atlas and create a free **M0** cluster.
2. *Database Access* → add a database user (username + password).
3. *Network Access* → add your IP (for testing you can use "Allow access from anywhere").
4. *Connect* → *Drivers* → copy the connection string. Put your password in it and add the database name:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/campusbazar`

**Option B – MongoDB on your own PC**
Install *MongoDB Community Server* (https://www.mongodb.com/try/download/community). It starts as a service. Your address is then `mongodb://127.0.0.1:27017/campusbazar`.

## 2. Fill the settings

```
copy backend\.env.example backend\.env        (Windows)
cp backend/.env.example backend/.env          (Mac/Linux)
```
Open `backend/.env` and set:
- `MONGODB_URI` – from step 1
- `JWT_SECRET` – a long random text. Make one with:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- `OWNER_EMAIL` – your own email (this becomes the main admin)
- `SMTP_*` – optional (only for real "forgot password" emails; see below)

The frontend needs no settings for local use.
**Never share `backend/.env` and never put it in the frontend.**

## 3. Run it

```
npm run setup          # installs everything (once)
npm run create-owner   # creates YOUR admin account (once) - asks name, phone, password twice
npm run dev            # starts API (http://localhost:4000) and website (http://localhost:5173)
```
Open http://localhost:5173 and sign in with `OWNER_EMAIL` and the password you chose.

## 3b. Set up email (needed for "verify with university email")
Students get a 6-digit code by email. Without email settings the code is only printed in the backend terminal (fine for you testing, useless for real students).
Fill `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` in `backend/.env`. Free options: Brevo (300 emails/day), Resend, or a Gmail account with an *App password* (`smtp.gmail.com`, port 587).

## 4. First test (5 minutes)
1. Open the site in a private window → **Create account** (full name, phone, email, **Password + Confirm password**).
2. Go to *Profile*, fill the details, upload an ID card photo → status becomes *pending*.
3. In your normal window (owner) open **Admin → Verifications** → view the ID photo → **Approve**.
4. The new member can now **Sell** an item. A second verified member sees the seller's phone number; nobody else does.

## Universities
- JUST is created automatically on the first start.
- **Only the owner** can add more: *Admin -> Universities -> Add university*. Enter a short name (KU), full name, the **email ending** (for Khulna University: `ku.ac.bd`) the department list and **at least one campus pickup spot** (each campus has its own meeting places; sellers choose from this list).
- Sign-up asks for the university. The home page shows the member's own university by default, with a dropdown to look at others. Phone numbers stay hidden between universities; buying across universities goes through the admin-assisted request.
- "Switch off" hides a university from sign-up. A university with members can't be deleted.

## Two ways to get verified (same level, same green badge)
1. **University email** - Profile -> *University email*: enter your `@university` email, get a code, type it. Instant. Your login email can stay Gmail. One university email can verify only one account.
2. **ID card** - upload an ID photo; any admin approves it.

## Free items
Tick "Free" when posting (price becomes 0). The home page has a **Free** button next to the categories.

## Categories
Books, Electronics, Vehicle, Furniture, Daily Essentials, Clothes, Sports, Shoes, Food, Courses, Services, Subscriptions, Others (+ the Free button). Old "Bicycles" items become "Vehicle" automatically.

## Photos
1 to 5 photos per item. Every photo has a red X to remove it (while posting and when editing), and "Make cover" chooses the first photo buyers see. Buyers can tap a photo to open it full screen and zoom in/out.

## How it works (same rules as before)
- Anyone can browse. Only **verified** members can post, save-contact, or see phone numbers.
- Verification needs an ID card photo for every role (student / teacher / staff).
- A verified member who edits their details keeps their old details until an admin approves the change.
- The **owner** can add/remove admins. Admins can't change each other or the owner.
- Photos are re-encoded on upload (GPS/EXIF removed, resized). ID cards are private (admins only).
- Banned members are blocked everywhere; their pending requests are closed.

## Notes
- **No email confirmation.** Accounts work right after sign-up (they still can't trade until verified).
- **Forgot password:** if `SMTP_*` is empty, the reset link is printed in the **backend terminal** (fine for testing). Fill `SMTP_*` to send real emails.
- Changing or resetting a password signs the account out on all other devices.
- Hidden/reported item photos stay reachable by their direct link (they are just not listed). Deleted items lose their photos.
- Scripts: `npm run typecheck`, `npm run build`.

## Putting it online
- Frontend (Vercel/Netlify/Cloudflare Pages): set `VITE_API_URL=https://your-api-address` at build time. The included `vercel.json` / `public/_redirects` make page refreshes work.
- Backend (Render/Railway/Fly/VPS): set the same variables as `backend/.env`, with `FRONTEND_URL=https://your-website` (CORS and reset links), start with `npm run start -w backend`.
- Use Atlas for the database. Run `npm run create-owner` once against it (with the production `MONGODB_URI`).

## Honest status
Everything compiles and the pure logic (Bangla search, photo cleaning, ID checks, tokens) is tested.
**The API has not yet been run against a live MongoDB** (the build environment could not run one). Do the first test above and tell me about anything that breaks.
