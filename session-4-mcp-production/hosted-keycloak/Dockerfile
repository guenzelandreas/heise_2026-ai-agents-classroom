# Keycloak with the workshop realm baked in, for hosting behind a TLS-terminating
# proxy (Azure Web App). Same version, features and realm as compose.yaml in the starter.
FROM quay.io/keycloak/keycloak:26.8.2

COPY realm.json /opt/keycloak/data/import/practice-realm.json

# The proxy terminates TLS and tells Keycloak the public scheme and host in X-Forwarded-* headers.
# KC_HOSTNAME (the public https URL) and the admin credentials come from the app settings.
ENV KC_PROXY_HEADERS=xforwarded

# start-dev keeps the realm in a database inside the container: every restart imports
# realm.json again and creates new signing keys. Fine for a workshop, not for production.
CMD ["start-dev", "--import-realm", "--features=cimd,resource-indicators"]
