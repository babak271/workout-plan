# The Firebase emulators, so that Java and firebase-tools never have to be installed on the host.
FROM node:24-trixie-slim

# firebase-tools 16 refuses any Java older than 25
RUN apt-get update \
    && apt-get install -y --no-install-recommends openjdk-25-jre-headless \
    && rm -rf /var/lib/apt/lists/*
RUN npm install -g firebase-tools@16.0.1 && npm cache clean --force
# downloaded now, so that starting a container needs no network
RUN firebase setup:emulators:firestore

# firebase.json and firestore.rules are mounted here
WORKDIR /app
EXPOSE 8080 9099
# a demo- project needs no Firebase login and can never reach a real one
CMD ["firebase", "emulators:start", "--project", "demo-workout", "--only", "auth,firestore"]
