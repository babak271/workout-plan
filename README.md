# Workout Plan

A small web app where family and friends keep their own workout plans, follow
them day by day and share them by link. It opens with a starter plan that needs
no account. Signing in with Google lets you make your own.

It is a static React site on GitHub Pages, at
<https://babak271.github.io/workout-plan/>. Plans are stored in Firebase
(Firestore).

**Every push to `main` publishes the site**, if lint and all tests pass.

## Run it locally

You need Node 24 (25 also works) and, for signing in and the rules tests, Docker.

```sh
npm ci
npm run dev
```

Open <http://localhost:5173/workout-plan/>.

## Try signing in, with the emulators

The Firebase emulators stand in for the real project, so no Firebase account is
needed. They run in a Docker container, so Java and the Firebase tools are never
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

## Remove the Docker image

```sh
npm run emulators:clean
```

This removes the container and every image built for it, and leaves everything
else in Docker alone. Docker's build cache stays, because it is shared with your
other projects. `docker builder prune` clears it, for all of them.

## Update the exercise library

The drawings in `public/library` come from
[Everkinetic](https://github.com/everkinetic/data), at one fixed commit. To move
to another:

1. In `scripts/import-everkinetic.mjs`, change `COMMIT`, and
   `EXPECTED_EXERCISES` and `EXPECTED_DRAWINGS` if the numbers changed (the
   script stops and tells you the new ones).
2. Run `node scripts/import-everkinetic.mjs`.
3. Change the commit in `public/library/LICENSE.md`.
4. Run `npm test`.

The licence (CC BY-SA 4.0) requires the credit on the About page. If you ever
change a drawing, the credit must say so.

## Set up Firebase

Until this is done, the site shows the starter plan and nobody can sign in.

1. In the [Firebase console](https://console.firebase.google.com/), create a
   project on the free **Spark** plan. Do not add a billing account: without
   one, nothing can cost money.
2. Under Authentication, enable the **Google** sign-in provider.
3. In Authentication's settings, add `babak271.github.io` to the authorised
   domains.
4. Create a Firestore database in **production mode**.
5. Open the database's Rules tab, replace everything there with the contents of
   `firestore.rules`, and publish.
6. In the project settings, add a web app and copy its config. In
   `src/firebase/config.ts`, put it in place of the `null` in
   `const project: FirebaseOptions | null = null`. The config is public and safe
   to commit: the rules are what protect the plans.
7. Push to `main`.

Publishing the site does **not** publish the rules. Whenever `firestore.rules`
changes, repeat step 5.
