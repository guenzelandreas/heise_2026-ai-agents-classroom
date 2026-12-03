#!/usr/bin/env bash
# Builds the Keycloak image with the workshop realm and runs it as an Azure Web App.
# Run again after changing realm.json: it pushes a new image and restarts the app.
#
# Usage: ./deploy.sh            (needs: az login, docker)
# Delete everything afterwards: az group delete -n "$RESOURCE_GROUP"
set -euo pipefail

RESOURCE_GROUP="${RESOURCE_GROUP:-rg-agent-classroom}"
REGISTRY="${REGISTRY:-acragentclassroom}"
PLAN="${PLAN:-plan-agent-classroom}"
APP="${APP:-kc-agent-classroom}"
IMAGE="keycloak-practice:$(date +%Y%m%d-%H%M%S)"

here="$(cd "$(dirname "$0")" && pwd)"
realm="$here/../../session-4-starter/keycloak/realm.json"

# Build context: the Dockerfile next to this script plus the realm from the starter.
context="$(mktemp -d)"
trap 'rm -rf "$context"' EXIT
cp "$here/Dockerfile" "$realm" "$context/"

az acr show -g "$RESOURCE_GROUP" -n "$REGISTRY" -o none 2>/dev/null ||
  az acr create -g "$RESOURCE_GROUP" -n "$REGISTRY" --sku Basic -o none
az acr login -n "$REGISTRY"
docker build -t "$REGISTRY.azurecr.io/$IMAGE" "$context"
docker push "$REGISTRY.azurecr.io/$IMAGE"

az appservice plan show -g "$RESOURCE_GROUP" -n "$PLAN" -o none 2>/dev/null ||
  az appservice plan create -g "$RESOURCE_GROUP" -n "$PLAN" --is-linux --sku B2 -o none

if ! az webapp show -g "$RESOURCE_GROUP" -n "$APP" -o none 2>/dev/null; then
  registry_id="$(az acr show -g "$RESOURCE_GROUP" -n "$REGISTRY" --query id -o tsv)"
  # The app pulls the image with its managed identity, so the registry needs no admin user.
  az webapp create -g "$RESOURCE_GROUP" -p "$PLAN" -n "$APP" \
    --container-image-name "$REGISTRY.azurecr.io/$IMAGE" \
    --assign-identity '[system]' --role AcrPull --scope "$registry_id" \
    --acr-use-identity --acr-identity '[system]' --https-only true -o none
  # The admin password is generated once and only stored in the app settings.
  az webapp config appsettings set -g "$RESOURCE_GROUP" -n "$APP" -o none --settings \
    WEBSITES_PORT=8080 \
    WEBSITES_CONTAINER_START_TIME_LIMIT=600 \
    KC_HOSTNAME="https://$APP.azurewebsites.net" \
    KC_BOOTSTRAP_ADMIN_USERNAME=admin \
    KC_BOOTSTRAP_ADMIN_PASSWORD="$(openssl rand -base64 24)"
  az webapp config set -g "$RESOURCE_GROUP" -n "$APP" --always-on true -o none
else
  az webapp config container set -g "$RESOURCE_GROUP" -n "$APP" \
    --container-image-name "$REGISTRY.azurecr.io/$IMAGE" -o none
  az webapp restart -g "$RESOURCE_GROUP" -n "$APP"
fi

echo "Issuer: https://$APP.azurewebsites.net/realms/practice"
