import assert from "node:assert/strict";
import test from "node:test";
import handler, { campusLocalDateTimeToUtc } from "../netlify/functions/api.ts";

test("converts a valid campus local time to UTC", () => {
  const value = campusLocalDateTimeToUtc("2026-03-08T01:30", "America/New_York");
  assert.equal(value.toISOString(), "2026-03-08T06:30:00.000Z");
});

test("rejects nonexistent and ambiguous daylight-saving local times", () => {
  assert.throws(() =>
    campusLocalDateTimeToUtc("2026-03-08T02:30", "America/New_York"),
  );
  assert.throws(() =>
    campusLocalDateTimeToUtc("2026-11-01T01:30", "America/New_York"),
  );
});

test("rejects cross-origin state-changing requests", async () => {
  const request = new Request("https://campus.example.net/api/events", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      host: "campus.example.net",
      "content-type": "application/json",
    },
    body: "{}",
  });
  const result = await handler(request, {});
  assert.equal(result.status, 403);
});

test("rejects state-changing requests from a different scheme", async () => {
  const request = new Request("https://campus.example.net/api/events", {
    method: "POST",
    headers: {
      origin: "http://campus.example.net",
      host: "campus.example.net",
      "content-type": "application/json",
    },
    body: "{}",
  });
  const result = await handler(request, {});
  assert.equal(result.status, 403);
});

test("returns a not-found response for unknown API routes", async () => {
  const request = new Request("https://campus.example.net/api/missing", {
    headers: { host: "campus.example.net" },
  });
  const result = await handler(request, {});
  assert.equal(result.status, 404);
});
