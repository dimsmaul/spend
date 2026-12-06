// Shared by the tenant function: responses, CORS and the identity check.
// Kept free of Deno APIs so it can be tested anywhere.

export interface Deps {
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
};

export const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** Errors are short codes; the app translates them. */
export const fail = (status: number, error: string) => reply(status, { error });

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export interface SignedInUser {
  id: string;
  email: string;
}

/** The user the identity project confirms for this token, with a lowercase email; null otherwise. */
export async function signedInUser(request: Request, { env, fetch }: Deps): Promise<SignedInUser | null> {
  const authorization = request.headers.get("authorization");
  const url = env("IDENTITY_SUPABASE_URL");
  const apikey = env("IDENTITY_SUPABASE_ANON_KEY");
  if (!authorization || !url || !apikey) return null;
  const response = await fetch(`${url}/auth/v1/user`, { headers: { authorization, apikey } }).catch(() => null);
  if (!response?.ok) return null;
  const user = await response.json().catch(() => null);
  // An unconfirmed address proves nothing about who owns it.
  const confirmed = user?.email_confirmed_at ?? user?.confirmed_at;
  return confirmed && typeof user.id === "string" && typeof user.email === "string"
    ? { id: user.id, email: user.email.toLowerCase() }
    : null;
}
