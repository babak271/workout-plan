# Workout Plan

A small web app where family and friends keep their own workout plans, follow
them day by day and share them by link. It opens with a starter plan that needs
no account. Signing in with Google lets you make your own.

It is a static React site on GitHub Pages, at
<https://babak271.github.io/workout-plan/>. Plans are stored in Firebase
(Firestore).

**Every push to `main` publishes the site**, if lint and all tests pass.

## Run it locally

You need Node 24 (25 also works) and, for the emulators and the rules tests,
Docker.

```sh
npm ci
npm run dev
```

Open <http://localhost:5173/workout-plan/>.

Once `src/firebase/config.ts` holds the real config (see
[Set up Firebase](#set-up-firebase)), plain `npm run dev` uses the **real
project**: what you save, delete or share there is real. To experiment safely,
use the emulators, as below.

## Try signing in, with the emulators

The Firebase emulators stand in for the real project, so no Firebase account is
needed. With `VITE_USE_EMULATORS=1` the app never uses the real config. The
emulators run in a Docker container, so Java and the Firebase tools are never
installed on your computer.

```sh
npm run emulators:start
VITE_USE_EMULATORS=1 npm run dev
```

The first start takes a few minutes. When you tap "Sign in", the emulator shows
its own window where you can add a made-up account.

```sh
npm run emulators:stop
```

Stopping deletes the made-up accounts and the plans saved in the emulator.
After editing `firestore.rules`, stop and start again so the app gets the new
rules.

## Tests

```sh
npm test                # the app, no Docker needed

npm run emulators:start
npm run test:rules      # the access rules and plan storage, on the emulators
npm run emulators:stop
```

`npm run test:rules` **clears the plans saved in the local emulator**.

`npm run lint` checks the code and `npm run build` checks the types and builds
the site.

## Without a connection

The built site can be added to the Home Screen and opens without a connection.
Plans are kept on the device until sign-out. They open from there, and Firestore
is asked again only when they are more than an hour old (`FRESH_MS` in
`src/lib/kept_plans.ts`), when someone edits or shares one, or on **Refresh** in
My plans. Saving, sharing, shared links and videos need a connection.

The device also remembers which day of each plan was used last, for 4 hours
(`REMEMBER_MS` in `src/lib/last_day.ts`), so that a reload in the middle of a
workout returns to it.

This part does not run in `npm run dev`. To try it, use `npm run build` and
`npm run preview`; that uses the real project, unless `VITE_USE_EMULATORS=1` is
set for the build.

After publishing, people get the new version the second time they open the app.

## Remove the Docker image

```sh
npm run emulators:clean
```

This removes the `workout-plan-emulators` container, and the images that have
that name or label. It leaves everything else in Docker alone.

Docker may also keep build cache from building the image. `clean` does not touch
it, because other projects may use that cache. To clear it, see
[Docker's documentation](https://docs.docker.com/reference/cli/docker/builder/prune/).

## Update the exercise library

The drawings in `public/library` come from
[Everkinetic](https://github.com/everkinetic/data), at one fixed commit. To move
to another:

1. In `scripts/import-everkinetic.mjs`, change `COMMIT`.
2. Run `node scripts/import-everkinetic.mjs`. If the number of exercises or
   drawings changed, it stops and tells you the new numbers: put them in
   `EXPECTED_EXERCISES` and `EXPECTED_DRAWINGS` and run it again.
3. Put the same two numbers in the test "every drawing named in the index is on
   disk", at the end of `src/lib/library.test.ts`.
4. Change the commit in `public/library/LICENSE.md`. It appears twice, in the
   text and in the link.
5. Run `npm test`. Other tests in `src/lib/library.test.ts` expect certain
   exercises to keep their numbers, such as `0122` for Barbell Squat. If a new
   muscle name has no label, add one to `MUSCLE_LABELS` in `src/lib/library.ts`.
6. Plans refer to drawings by exercise number, in `src/starter.json` and in
   people's saved plans. Check that the numbers still mean the same exercises;
   the tests do not compare them with the new library. If a starter drawing has
   to change, change `src/starter.json` and the list in `src/starter.test.ts`.

The licence (CC BY-SA 4.0) requires the credit on the About page. If you ever
change a drawing, the credit must say so.

## Set up Firebase

Until this is done, the site shows the starter plan and nobody can sign in.

1. In the [Firebase console](https://console.firebase.google.com/), create a
   project on the free **Spark** plan. Do not add a billing account: without
   one, nothing can cost money.
2. Under Authentication, enable the **Google** sign-in provider.
3. In Authentication's settings, add `babak271.github.io` to the authorised
   domains. To try the real project with `npm run dev`, add `localhost` too:
   projects created since 28 April 2025 don't have it by default.
4. Create a Firestore database in **production mode**.
5. Open the database's Rules tab, replace everything there with the contents of
   `firestore.rules`, and publish.
6. In the project settings, add a web app and copy its config. In
   `src/firebase/config.ts`, put it in place of the `null` in
   `const project: FirebaseOptions | null = null`. The config is public and safe
   to commit: the rules are what protect the plans.
7. Try signing in, saving and sharing with `npm run dev`. Then remove
   `localhost` from the authorised domains again.
8. Push to `main`.

Publishing the site does **not** publish the rules. Whenever `firestore.rules`
changes, repeat step 5.

## If the app says it has reached its free limit

The free plan limits how much is read and written in a day, and how much is
stored. The Usage tab of Firestore in the Firebase console shows which limit it
is.

- **Reads or writes:** the count starts again every day, so wait until tomorrow.
- **Storage:** this doesn't reset by itself. In the Data tab, look through
  `plans` and `shares` for junk, such as many documents with the same
  `ownerUid` that nobody here made, and delete it. Deleting can't be undone.
