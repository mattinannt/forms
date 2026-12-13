import { serve } from "@hono/node-server";
import { application } from "./http.ts";
import { database } from "./database.ts";
const port = Number(process.env.PORT ?? 3000);
const origin = new URL(process.env.APP_ORIGIN ?? "http://localhost:" + port);
if (
  origin.protocol !== "https:" &&
  !["localhost", "127.0.0.1"].includes(origin.hostname)
)
  throw Error("Set APP_ORIGIN to an HTTPS URL");
const db = database(process.env.DATABASE_PATH ?? "data/forms.sqlite");
const server = serve(
  { fetch: application(db, origin.origin).fetch, port },
  () => console.log("Forms at " + origin.origin),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => db.close()));
