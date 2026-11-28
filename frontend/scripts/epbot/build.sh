#!/usr/bin/env bash
# Builds EPBot for the browser and Node: the .NET project in frontend/epbot (EPBotNET.dll, Edward
# Piwowar's bidding engine, and our interface Interop.cs) into frontend/public/epbot/_framework,
# which is committed so nobody needs .NET to run or deploy the app. Needs the .NET 10 SDK.
# Run from frontend/: bash scripts/epbot/build.sh
set -euo pipefail
cd "$(dirname "$0")/../../epbot"
DOTNET="${DOTNET:-dotnet}"
command -v "$DOTNET" >/dev/null || DOTNET="/c/Program Files/dotnet/dotnet"
rm -rf bin/Release/net10.0/publish
"$DOTNET" publish -c Release -nologo -v q
OUT=../public/epbot/_framework
rm -rf "$OUT"
mkdir -p "$OUT"
cp bin/Release/net10.0/publish/wwwroot/_framework/* "$OUT"/
ls -l "$OUT"
