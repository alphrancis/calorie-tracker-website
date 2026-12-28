# Calorie Tracker website

Web version of the Calorie Tracker Flutter app. Records are stored online in Firebase
(Authentication + Cloud Firestore), separately for each signed-in user.

## Run it on this computer

    npm install
    npm run dev          # open http://localhost:5173

This uses the real Firebase project in `.env.production` (see "Go live", steps 1 to 5). To try
things without touching real records, use a local test database. It is emptied when the emulators stop.

    npm run emulators    # terminal 1 (needs Java)
    npm run dev:test     # terminal 2, then open http://localhost:5174

## Tests

    npm test             # calorie maths, dates, food search, AI answer parsing
    npm run test:rules   # database privacy rules (stop the emulators first)

## Go live

1. Create a project at https://console.firebase.google.com (the free Spark plan is enough).
2. Authentication > Sign-in method: enable **Email/Password** and **Google**.
3. Firestore Database: create a database in production mode. The location can't be changed later.
4. Project settings > Your apps: add a **Web app**. Copy `.env.production.example` to
   `.env.production` and fill in the four values.
5. `firebase login --reauth`, then `firebase use --add` in this folder and pick the project.
6. `firebase deploy --only firestore:rules` publishes the privacy rules.
7. Import this repository in Vercel. Add the four values from `.env.production` and `GEMINI_API_KEY` as
   environment variables, then deploy.
8. Authentication > Settings > Authorized domains: add the Vercel address, so Google sign-in works there.

`npm run deploy` publishes to Firebase Hosting instead. Photo scanning then needs each person's own key,
because the function runs only on Vercel.

## Where records are stored

| Path | Contents |
| --- | --- |
| `users/{uid}` | name, body profile and running fast |
| `users/{uid}/days/{yyyy-mm-dd}` | foods and water logged that day |
| `users/{uid}/weights/{yyyy-mm-dd}` | weight entries |
| `users/{uid}/exceeded/{yyyy-mm-dd}` | days over the calorie limit: eaten, limit and how far over |
| `users/{uid}/meals/{id}` | saved meals |
| `users/{uid}/foods/{id}` | custom foods and remembered online foods |
| `users/{uid}/photos/{id}` | small meal thumbnails |

`firestore.rules` lets each user read and write only their own records.

## Photo scanning

`api/scan.js` is a Vercel function. It checks that the person is signed in, then asks Gemini with
`GEMINI_API_KEY`, which never reaches the browser. On this computer, put `GEMINI_API_KEY=...` in
`.env.local`, which git ignores; `npm run dev` runs the same function. Don't start the name with
`VITE_`, because those values are made public. People can also add their own key in Settings; that one stays
in their browser.

**Add food > New food** uses the same function to read the nutrition facts on a package. The AI copies the
numbers as printed, and the site works out the values per 100 g.

`src/lib/foods.json` is a copy of the food list in the Flutter app, with corrected values for fishball and pork BBQ. `src/lib/meals.json` adds more meals,
with typical values per 100 g.

`src/data/ph-products` holds about 4,000 packaged products sold in the Philippines, from [Open Food Facts](https://world.openfoodfacts.org)
under the Open Database License. It loads only on the screens that search foods. `node scripts/ph-products.mjs` rebuilds it from the latest export.

Food photos: `src/data/food-photos/photos.json` names the file in `public/foods` for each built-in food, and `credits.json` says who took it.
Packages show their front photo from Open Food Facts. `product-photos.json` fills in products without one. A `~` in front means the
photo shows something similar, and the site says so. The eye button next to a food opens its photo. `src/lib/photos.js` reads all of these.
