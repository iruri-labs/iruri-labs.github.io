#!/usr/bin/env bash
# Creates or updates the booking service. Safe to run again: after a change to the
# meeting days or hours in ../ces-config.js, or to anything in this folder.
#
#   ./deploy.sh
#
# Settings come from .env next to this file (see .env.example).
set -euo pipefail
cd "$(dirname "$0")"

if [ -f .env ]; then set -a; . ./.env; set +a; fi
: "${MAIL_FROM_ADDRESS:?Set MAIL_FROM_ADDRESS in _backend/.env (see .env.example)}"
: "${HOST_NOTIFY:?Set HOST_NOTIFY in _backend/.env (see .env.example)}"

REGION="${AWS_REGION:-ap-northeast-2}"
STACK="${STACK:-iruri-ces-booking}"
MAIL_FROM_NAME="${MAIL_FROM_NAME:-Iruri Labs}"
SES_IDENTITY="${SES_IDENTITY:-$MAIL_FROM_ADDRESS}"
SES_CONFIGURATION_SET="${SES_CONFIGURATION_SET:-*}"
SITE_URL="${SITE_URL:-https://iruri-labs.com/ces/}"
ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-https://iruri-labs.com,https://www.iruri-labs.com,http://localhost:5500,http://127.0.0.1:5500,http://localhost:8000,http://127.0.0.1:8000}"

SCHEDULE="$(node schedule.mjs ../ces-config.js | base64 | tr -d '\n')"

echo "Stack $STACK in $REGION"
aws cloudformation deploy \
    --region "$REGION" \
    --stack-name "$STACK" \
    --template-file template.yaml \
    --capabilities CAPABILITY_IAM \
    --no-fail-on-empty-changeset \
    --tags project=iruri-ces-booking \
    --parameter-overrides \
        "Schedule=$SCHEDULE" \
        "MailFromName=$MAIL_FROM_NAME" \
        "MailFromAddress=$MAIL_FROM_ADDRESS" \
        "SesIdentity=$SES_IDENTITY" \
        "SesConfigurationSet=$SES_CONFIGURATION_SET" \
        "HostNotify=$HOST_NOTIFY" \
        "SiteUrl=$SITE_URL" \
        "AllowedOrigins=$ALLOWED_ORIGINS"

BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT
(cd src && zip -q -X "$BUILD/function.zip" index.mjs core.mjs banner.jpg)
aws lambda wait function-updated --region "$REGION" --function-name "$STACK"
aws lambda update-function-code --region "$REGION" --function-name "$STACK" --zip-file "fileb://$BUILD/function.zip" --query 'CodeSha256' --output text
aws lambda wait function-updated --region "$REGION" --function-name "$STACK"

URL="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)"
echo
echo "Booking service: ${URL%/}"
echo "Put that address in booking.api in ces-config.js if it is not there yet."
