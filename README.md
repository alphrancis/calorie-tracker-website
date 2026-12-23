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
6. `npm run deploy` publishes the privacy rules and the website.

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

The Gemini key for photo scanning is `VITE_GEMINI_KEY` in `.env.local`, which git ignores. It becomes
part of the built website, so anyone who visits the published site can read it. Before going live,
move scanning behind a server function or accept that others can use up the key's quota. People can also
add their own key in Settings; that one stays in their browser.

`src/lib/foods.json` is a copy of the food list in the Flutter app. `src/lib/meals.json` adds more meals,
with typical values per 100 g.
