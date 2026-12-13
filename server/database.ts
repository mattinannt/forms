import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
export function database(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;",
  );
  const migrations = [
    `
 CREATE TABLE users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,hash TEXT NOT NULL);
 CREATE TABLE credentials(id TEXT PRIMARY KEY,user TEXT REFERENCES users,digest TEXT UNIQUE NOT NULL,name TEXT,expires INTEGER NOT NULL);
 CREATE INDEX user_credentials ON credentials(user,expires);
 CREATE INDEX expiration ON credentials(expires);
 CREATE TABLE workspaces(id TEXT PRIMARY KEY,name TEXT NOT NULL);
 CREATE TABLE members(workspace TEXT REFERENCES workspaces,user TEXT REFERENCES users,role TEXT NOT NULL,PRIMARY KEY(workspace,user));
 CREATE INDEX memberships ON members(user);
 CREATE TABLE forms(id TEXT PRIMARY KEY,workspace TEXT REFERENCES workspaces,title TEXT NOT NULL,theme TEXT NOT NULL,design TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,status TEXT NOT NULL DEFAULT 'draft',liveRevision INTEGER,updated INTEGER NOT NULL);
 CREATE INDEX library ON forms(workspace,updated DESC);
 CREATE TABLE publications(form TEXT REFERENCES forms,revision INTEGER,design TEXT NOT NULL,PRIMARY KEY(form,revision));
 CREATE TABLE responses(id INTEGER PRIMARY KEY,form TEXT,revision INTEGER,request TEXT NOT NULL,answers TEXT NOT NULL,created INTEGER NOT NULL,FOREIGN KEY(form,revision) REFERENCES publications(form,revision),UNIQUE(form,request));
 CREATE INDEX inbox ON responses(form,id DESC);
 CREATE TABLE activity(id INTEGER PRIMARY KEY,user TEXT REFERENCES users,action TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL);
 `,
  ];
  const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
  if (version > migrations.length)
    throw Error("Upgrade Forms before opening this database");
  for (const [i, sql] of migrations.entries())
    if (i >= version)
      db.exec(`BEGIN IMMEDIATE; ${sql} PRAGMA user_version=${i + 1}; COMMIT;`);
  function run(sql: string, ...v: SQLInputValue[]) {
    return db.prepare(sql).run(...v);
  }
  function one<T>(sql: string, ...v: SQLInputValue[]) {
    return db.prepare(sql).get(...v) as T | undefined;
  }
  function all<T>(sql: string, ...v: SQLInputValue[]) {
    return db.prepare(sql).all(...v) as T[];
  }
  function transaction<T>(fn: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
  return { run, one, all, transaction, close: () => db.close() };
}
export type Database = ReturnType<typeof database>;
