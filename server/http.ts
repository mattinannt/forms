import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { serveStatic } from "@hono/node-server/serve-static";
import { getConnInfo } from "@hono/node-server/conninfo";
import { openapi, operations, type Op } from "./contract.ts";
import { digest, Failure, service } from "./service.ts";
import type { Database } from "./database.ts";

export function application(db: Database, origin: string) {
  const app = new Hono();
  const secure = origin.startsWith("https:");
  const cookies = {
    httpOnly: true,
    sameSite: "Lax" as const,
    path: "/",
    secure,
  };
  const rates = new Map<string, number>();
  let reset = 0;
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
      },
      referrerPolicy: "no-referrer",
    }),
  );
  const version = process.env.FORMS_REVISION || "dev";
  app.get("/health", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json({ ...db.one<{ ok: number }>("SELECT 1 AS ok"), version });
  });
  app.get("/openapi.json", (c) => c.json(openapi));
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: 256 * 1024,
      onError: (c) => c.json({ error: "Request exceeds 256 KiB." }, 413),
    }),
  );
  app.post("/api/v1/:op", async (c) => {
    c.header("Cache-Control", "no-store");
    const key = c.req.param("op") as Op;
    if (!Object.hasOwn(operations, key))
      throw new Failure("Unknown operation.", 404);
    if (!/^application\/json(?:;|$)/i.test(c.req.header("content-type") ?? ""))
      throw new Failure("Send JSON.", 415);
    if (c.req.header("origin") && c.req.header("origin") !== origin)
      throw new Failure("Unexpected origin.", 403);
    const now = Date.now();
    if (now >= reset) {
      reset = now + 60000;
      rates.clear();
      db.run("DELETE FROM credentials WHERE expires<=?", now);
    }
    const ip =
      (process.env.TRUST_CLOUDFLARE === "true" &&
        c.req.header("cf-connecting-ip")) ||
      (c.env ? getConnInfo(c).remote.address : "local");
    const auth = key === "login" || key === "register";
    const bucket =
      ip + (auth ? ":auth" : key === "submit" ? ":submit" : ":api");
    const n = (rates.get(bucket) ?? 0) + 1;
    if (rates.size > 50000 || n > (auth ? 15 : key === "submit" ? 60 : 600))
      throw new Failure("Too many requests. Try again in a minute.", 429);
    rates.set(bucket, n);
    const spec = operations[key];
    const bearer = c.req.header("authorization");
    const secret = bearer
      ? bearer.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      : getCookie(c, "forms_session");
    const session = secret
      ? db.one<{ id: string; user: string; name: string | null }>(
          "SELECT id,user,name FROM credentials WHERE digest=? AND expires>? AND (name IS NOT NULL)=?",
          digest(secret),
          now,
          bearer ? 1 : 0,
        )
      : undefined;
    if (spec.access !== "public" && !session)
      throw new Failure("Sign in to continue.", 401);
    if (spec.access === "session" && bearer)
      throw new Failure("Browser session required.", 403);
    const parsed = spec.input.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new Failure(
        [first.path.join(" › "), first.message].filter(Boolean).join(" — "),
      );
    }
    const handlers = service(db, session?.user ?? "", session?.id ?? "");
    if (key === "register" || key === "login") {
      const result = await handlers[key](
        parsed.data as { username: string; password: string },
      );
      setCookie(c, "forms_session", result.token, {
        ...cookies,
        maxAge: 7 * 86400,
      });
      return c.json({ ok: true });
    }
    if (key === "logout" && !bearer) deleteCookie(c, "forms_session", cookies);
    // The operation determines both the input schema and the handler.
    return c.json(await handlers[key](parsed.data as never));
  });
  app.onError((error, c) => {
    if (error instanceof Failure)
      return c.json({ error: error.message }, error.status as 400);
    console.error(
      "Internal error",
      error.name,
      error.stack?.split("\n").slice(1, 4),
    );
    return c.json({ error: "Something went wrong." }, 500);
  });
  app.use("/assets/*", async (c, next) => {
    await next();
    if (c.res.ok)
      c.header("Cache-Control", "public,max-age=31536000,immutable");
  });
  app.use("*", serveStatic({ root: "./dist" }));
  app.get("*", serveStatic({ path: "./dist/index.html" }));
  return app;
}
