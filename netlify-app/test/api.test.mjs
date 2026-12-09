import assert from "node:assert/strict";
import test from "node:test";
import handler, { campusLocalDateTimeToUtc } from "../netlify/functions/api.ts";
import { canViewDraftEvent } from "../netlify/functions/authorization.ts";
import {
  normalizePage,
  pageWindow,
  parsePageSize,
} from "../netlify/functions/pagination.ts";
import { safeReturnPath } from "../src/redirect.ts";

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

test("draft event details are visible only to its organizer or an administrator", () => {
  assert.equal(
    canViewDraftEvent({ id: "owner", roles: ["Organizer"] }, "owner"),
    true,
  );
  assert.equal(
    canViewDraftEvent({ id: "other", roles: ["Organizer"] }, "owner"),
    false,
  );
  assert.equal(
    canViewDraftEvent({ id: "participant", roles: [] }, "owner"),
    false,
  );
  assert.equal(
    canViewDraftEvent({ id: "admin", roles: ["Administrator"] }, "owner"),
    true,
  );
  assert.equal(canViewDraftEvent(null, "owner"), false);
});

test("pagination normalizes invalid pages and clamps requests to the last page", () => {
  assert.equal(normalizePage(null), 1);
  assert.equal(normalizePage("not-a-page"), 1);
  assert.equal(normalizePage("0"), 1);
  assert.equal(normalizePage("-2"), 1);
  assert.deepEqual(pageWindow(11, 10, 99), {
    currentPage: 2,
    totalPages: 2,
    offset: 10,
    resultStart: 11,
    resultEnd: 11,
  });
  assert.deepEqual(pageWindow(0, 10, 1), {
    currentPage: 1,
    totalPages: 0,
    offset: 0,
    resultStart: 0,
    resultEnd: 0,
  });
});

test("only supported administrator page sizes are accepted", () => {
  assert.equal(parsePageSize(null), 10);
  assert.equal(parsePageSize("25"), 25);
  assert.equal(parsePageSize("50"), 50);
  assert.equal(parsePageSize(""), null);
  assert.equal(parsePageSize("20"), null);
  assert.equal(parsePageSize("10.5"), null);
});

test("login return paths stay on the application origin", () => {
  const origin = "https://campus.example.net";
  assert.equal(safeReturnPath("/manage?section=events", origin), "/manage?section=events");
  assert.equal(safeReturnPath("https://attacker.example/path", origin), "/");
  assert.equal(safeReturnPath("//attacker.example/path", origin), "/");
  assert.equal(safeReturnPath("http://[", origin), "/");
  assert.equal(safeReturnPath(null, origin), "/");
});
