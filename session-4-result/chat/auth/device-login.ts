/**
 * OAuth 2.0 Device Authorization Grant (RFC 8628), for clients that cannot receive a browser
 * redirect, such as this console chat. The chat asks Keycloak for a device code and a short user
 * code; the user opens the verification URL in any browser and signs in there; meanwhile the chat
 * polls the token endpoint until the sign-in is done. The chat never sees the password and needs
 * no secret: `practice-chat` is a public client.
 */
export async function deviceLogin(issuer: string, clientId: string): Promise<string> {
  // The endpoints come from the issuer's OpenID Connect discovery document.
  const discovery = await fetch(`${issuer}/.well-known/openid-configuration`);
  if (!discovery.ok) throw new Error(`No OpenID configuration at ${issuer} (HTTP ${discovery.status})`);
  const { device_authorization_endpoint, token_endpoint } = (await discovery.json()) as Record<string, string>;
  if (!device_authorization_endpoint || !token_endpoint) throw new Error(`${issuer} does not offer the device flow`);

  const post = async (url: string, params: Record<string, string>) => {
    const response = await fetch(url, {
      method: 'POST',
      body: new URLSearchParams({ client_id: clientId, ...params }),
    });
    return { ok: response.ok, body: (await response.json()) as Record<string, string | number | undefined> };
  };

  const device = await post(device_authorization_endpoint, { scope: 'openid profile email' });
  if (!device.ok) throw new Error(`Keycloak refused the device request: ${JSON.stringify(device.body)}`);
  const { device_code, user_code, verification_uri_complete, expires_in } = device.body;
  console.log(`To log in, open ${verification_uri_complete} in a browser and check that it shows ${user_code}.`);

  // authorization_pending: the user is not done yet. slow_down: we poll too often, wait 5 s longer from now on.
  let interval = Number(device.body.interval ?? 5);
  const deadline = Date.now() + Number(expires_in) * 1000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, interval * 1000));
    const token = await post(token_endpoint, {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: String(device_code),
    });
    if (token.ok) return String(token.body.access_token);
    if (token.body.error === 'slow_down') interval += 5;
    else if (token.body.error !== 'authorization_pending') {
      throw new Error(`No token: ${token.body.error_description ?? token.body.error}`);
    }
  }
  throw new Error('The code expired before the login was completed.');
}
