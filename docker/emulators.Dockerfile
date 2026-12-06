# Firebase Emulator Suite (Auth + Firestore + UI) for local development.
# Lets you run the whole app offline without installing Java locally.
FROM eclipse-temurin:21-jre AS jre

FROM node:22-bookworm-slim
COPY --from=jre /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk \
    PATH="/opt/java/openjdk/bin:${PATH}"

RUN npm install -g firebase-tools@15 \
 && firebase setup:emulators:firestore \
 && firebase setup:emulators:ui

WORKDIR /firebase
EXPOSE 4000 4400 4500 8180 9099 9150
CMD ["firebase", "emulators:start", "--project", "demo-secret-vault"]
