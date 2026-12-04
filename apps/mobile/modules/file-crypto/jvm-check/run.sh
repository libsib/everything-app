#!/bin/sh
# Checks the native crypto core (EvryCrypto.java) on a desktop JDK against the JS
# implementation, without building the app. Needs bun and a JDK 17+ on PATH.
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
bun "$here/make-fixtures.ts" "$out"
javac -d "$out" "$here/../android/src/main/java/expo/modules/filecrypto/EvryCrypto.java" "$here/EvryCryptoCheck.java"
java -cp "$out" EvryCryptoCheck "$out"
