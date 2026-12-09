---
layout: default
class: title-slide
---

# Part 4: Identity

Who is the user, three hops later?

<div class="small">Slides only</div>

---
clicks: 5
---

# Passing on the user's identity

<IdentityFlow />

<!--
Key message 4. In example 21 there is no authentication at all, on purpose. This is what it would take.
-->

---

# Identity lives below the agent protocols

<div class="columns">
<div>

<div class="layers">
  <div class="layer">A2UI <span>UI described by agents</span></div>
  <div class="layer">AG-UI · A2A <span>agent semantics: runs, events, messages, tasks</span></div>
  <div class="layer hl">HTTP + OAuth 2.0 <span>authentication, trust delegation: tokens in headers</span></div>
  <div class="layer hl">TLS <span>encryption</span></div>
</div>

</div>
<div>

- AG-UI and A2A describe what agents say to each other, not who is talking.
- The access token travels in the HTTP `Authorization` header, next to the protocol, not inside it.
- So every hop is an HTTP client and an HTTP server that must handle tokens.

</div>
</div>

---

# Gotchas: A2A and identity

- **A2A carries no identity in its messages.** The spec: "Identity information is handled at the protocol layer, not within A2A semantics." Credentials travel in HTTP headers.
- A2A does have security-related features:
  - Auth schemes declared in the agent card, including OIDC and mTLS
  - Signed agent cards
  - The authenticated extended card
  - `AUTH_REQUIRED` for a further credential in the middle of a task
- **Passing the user across several hops is not standardized.** There are only experimental extensions.

<div class="box">

The reference repo forwards the user's token to a Google ADK agent behind A2A and documents the gap to RFC 8693.

</div>

---

# Gotchas: tokens and Mastra

<div class="columns">
<div>

### Tokens

- "On-behalf-of" is Microsoft's term: Entra OBO uses the JWT bearer grant (RFC 7523).
- The neutral standard is **token exchange, RFC 8693**: impersonation or delegation (`act` claim).
- Keycloak supports standard token exchange since 26.2, internal to internal only.
- The MCP spec explicitly forbids token passthrough.

</div>
<div>

### Mastra

- With `server.auth`, the agent card is behind authentication too.
- The generated card declares `securitySchemes: {}` and `security: []`, although the server requires a token.
- `A2AAgent` has only static `headers` per instance. A per-user token needs an instance per request, e.g. `agents` as a function of `requestContext`.
- Nothing for token exchange is built in.

</div>
</div>

<div class="box">

Every piece of this must be built and tested, and every piece can fail. Agents distributed over the network are anything but simple.

</div>
