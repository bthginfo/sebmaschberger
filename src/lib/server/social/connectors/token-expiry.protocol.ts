import assert from "node:assert/strict";
import { createYoutubeClient } from "./youtube";
import { ConnectorError } from "./provider-contract";
export const tokenExpiryCases = [
  {
    name: "Google time-based refresh access is stored and remains bounded after refresh responses omit the expiry",
    run: async () => {
      let call = 0;
      const at = "2026-11-03T10:00:00.000Z",
        scope = "https://www.googleapis.com/auth/youtube.force-ssl",
        client = createYoutubeClient({
          now: () => at,
          fetch: async () => {
            call++;
            return Response.json(
              call === 1
                ? {
                    access_token: "fixture-only-access",
                    refresh_token: "fixture-only-refresh",
                    expires_in: 3600,
                    refresh_token_expires_in: 604800,
                    scope,
                  }
                : { access_token: "fixture-only-renewed", expires_in: 3600 },
            );
          },
        }),
        app = { clientId: "fixture", clientSecret: "fixture-only" },
        session = await client.exchange!({
          app,
          redirectUri: "https://owned.example/callback",
          code: "fixture-only",
          verifier: "fixture-only",
        });
      assert.equal(session.refreshExpiresAt, "2026-11-10T10:00:00.000Z");
      const next = await client.refresh!({ app, session });
      assert.equal(next.refreshExpiresAt, session.refreshExpiresAt);
      assert.equal(next.refreshToken, session.refreshToken);
    },
  },
  {
    name: "Google malformed known refresh expiry is rejected without exposing provider data",
    run: async () => {
      const client = createYoutubeClient({
        now: () => "2026-11-03T10:00:00.000Z",
        fetch: async () =>
          Response.json({
            access_token: "fixture-private",
            refresh_token: "fixture-private-refresh",
            expires_in: 3600,
            refresh_token_expires_in: -1,
            scope: "https://www.googleapis.com/auth/youtube.force-ssl",
          }),
      });
      await assert.rejects(
        () =>
          client.exchange!({
            app: { clientId: "fixture", clientSecret: "fixture" },
            redirectUri: "https://owned.example/callback",
            code: "fixture",
            verifier: "fixture",
          }),
        (error: unknown) =>
          error instanceof ConnectorError && error.kind === "expired" && !error.message.includes("fixture"),
      );
    },
  },
];
