import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const schema = await readFile(new URL("../netlify/schema.sql", import.meta.url), "utf8");

test("PostgreSQL schema enforces category, event lifecycle, duplicate, and capacity rules", async (t) => {
  const database = new PGlite();
  t.after(() => database.close());
  await database.exec(schema);
  await database.exec(schema);

  const firstUserId = "ac54d7a2-873c-47de-a913-4440f2cfa9b1";
  const secondUserId = "4bed37e9-5e1a-4b24-8b5a-e5ca09e21cd5";
  const organizerId = "89b652ed-64c9-4c72-9d62-a8c0abfb8498";
  await database.query(
    `INSERT INTO app_users(id, email, normalized_email, display_name, password_hash)
     VALUES
      ($1, 'one@example.test', 'ONE@EXAMPLE.TEST', 'One', 'test'),
      ($2, 'two@example.test', 'TWO@EXAMPLE.TEST', 'Two', 'test'),
      ($3, 'organizer@example.test', 'ORGANIZER@EXAMPLE.TEST', 'Organizer', 'test')`,
    [firstUserId, secondUserId, organizerId],
  );
  const category = await database.query("SELECT id FROM categories LIMIT 1");
  const [categoryRow] = category.rows;
  await assert.rejects(() =>
    database.query(
      "INSERT INTO categories(name, normalized_name) VALUES ('Academic duplicate', 'ACADEMIC')",
    ),
  );
  const eventResult = await database.query(
    `INSERT INTO events(
       title, description, location, starts_at, ends_at, capacity,
       status, category_id, organizer_id
     )
     VALUES (
       'Capacity Test', 'A test event for database constraints.',
       'Campus Hall', now() + interval '1 day', now() + interval '1 day 1 hour',
       1, 'Published', $1, $2
     )
     RETURNING id`,
    [categoryRow.id, organizerId],
  );
  const eventId = eventResult.rows[0].id;
  await assert.rejects(() =>
    database.query("DELETE FROM categories WHERE id = $1", [categoryRow.id]),
  );

  async function attempt(userId, targetEventId = eventId) {
    const result = await database.query(
      "SELECT try_register_for_event($1::uuid, $2) AS outcome",
      [userId, targetEventId],
    );
    return result.rows[0].outcome;
  }

  assert.equal(await attempt(firstUserId), "success");
  assert.equal(await attempt(firstUserId), "duplicate");
  assert.equal(await attempt(secondUserId), "full");
  assert.equal(await attempt(secondUserId, 9999), "not_found");
  const [cancelledEvent] = (
    await database.query(
      `INSERT INTO events(
         title, description, location, starts_at, ends_at, capacity,
         status, category_id, organizer_id
       )
       VALUES (
         'Cancelled Test', 'A test event for unavailable registrations.',
         'Campus Hall', now() + interval '1 day', now() + interval '1 day 1 hour',
         5, 'Cancelled', $1, $2
       )
       RETURNING id`,
      [categoryRow.id, organizerId],
    )
  ).rows;
  assert.equal(await attempt(secondUserId, cancelledEvent.id), "unavailable");

  const count = await database.query(
    "SELECT count(*)::integer AS total FROM registrations WHERE event_id = $1",
    [eventId],
  );
  assert.equal(count.rows[0].total, 1);
});
