import type { Context } from "@netlify/functions";
import bcrypt from "bcryptjs";
import { DateTime } from "luxon";
import { SignJWT, jwtVerify } from "jose";
import postgres from "postgres";
import { z } from "zod";
import { canViewDraftEvent } from "./authorization.ts";
import { normalizePage, pageWindow, parsePageSize } from "./pagination.ts";

type User = {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
};

type EventRecord = {
  id: number | string;
  title: string;
  description: string;
  location: string;
  starts_at: Date | string;
  ends_at: Date | string;
  capacity: number | string;
  status: string;
  category_id: number | string;
  category_name: string;
  organizer_id: string;
  organizer_name: string;
  registration_count: number | string;
};

class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let connection: ReturnType<typeof postgres> | undefined;

function db(): ReturnType<typeof postgres> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new ApiError(503, "The database has not been configured.");
  }

  connection ??= postgres(url, {
    max: 1,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
    ssl: "require",
  });
  return connection;
}

function signingKey(): Uint8Array {
  const secret = process.env.CEMS_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new ApiError(503, "Session signing has not been configured.");
  }
  return new TextEncoder().encode(secret);
}

function timeZone(): string {
  const zone = process.env.CAMPUS_TIME_ZONE;
  if (!zone) {
    throw new ApiError(503, "The campus time zone has not been configured.");
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    throw new ApiError(503, "The configured campus time zone is invalid.");
  }
  return zone;
}

function response(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extraHeaders,
    },
  });
}

function fail(status: number, message: string, details?: unknown): never {
  throw new ApiError(status, message, details);
}

function normalizePath(pathname: string): string {
  const functionPrefix = "/.netlify/functions/api";
  if (pathname.startsWith(functionPrefix)) {
    pathname = pathname.slice(functionPrefix.length);
  } else if (pathname === "/api") {
    pathname = "/";
  } else if (pathname.startsWith("/api/")) {
    pathname = pathname.slice(4);
  }
  return pathname || "/";
}

function ensureSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) {
    fail(403, "The request origin could not be verified.");
  }

  let requestOrigin: string;
  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    fail(403, "The request origin could not be verified.");
  }

  if (requestOrigin !== new URL(request.url).origin) {
    fail(403, "Cross-origin changes are not allowed.");
  }

  if (request.headers.get("sec-fetch-site") === "cross-site") {
    fail(403, "Cross-origin changes are not allowed.");
  }
}

async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    fail(415, "Send request data as JSON.");
  }

  try {
    return await request.json();
  } catch {
    fail(400, "The request body is not valid JSON.");
  }
}

async function sessionCookie(request: Request, userId: string): Promise<string> {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(signingKey());
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `cems_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secure}`;
}

function cookieFromRequest(request: Request): string | undefined {
  const cookie = request.headers.get("cookie");
  return cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("cems_session="))
    ?.slice("cems_session=".length);
}

async function currentUser(request: Request): Promise<User | null> {
  const token = cookieFromRequest(request);
  if (!token) {
    return null;
  }

  let userId: string;
  try {
    const { payload } = await jwtVerify(token, signingKey(), {
      algorithms: ["HS256"],
    });
    if (!payload.sub) {
      return null;
    }
    userId = payload.sub;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    return null;
  }

  const [user] = await db()`
    SELECT id, email, display_name, roles
      FROM app_users
     WHERE id = ${userId}::uuid
  `;
  return user
    ? {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        roles: user.roles,
      }
    : null;
}

async function requireUser(request: Request): Promise<User> {
  const user = await currentUser(request);
  if (!user) {
    fail(401, "Sign in to continue.");
  }
  return user;
}

function requireRole(user: User, role: string): void {
  if (!user.roles.includes(role)) {
    fail(403, "You do not have permission to perform this action.");
  }
}

async function rateLimit(request: Request, action: string): Promise<void> {
  const clientIp = request.headers.get("x-nf-client-connection-ip") ?? "unknown";
  const keyMaterial = new TextEncoder().encode(`${clientIp}:${process.env.CEMS_SESSION_SECRET}`);
  const digest = await crypto.subtle.digest("SHA-256", keyMaterial);
  const clientKey = Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");

  const allowed = await db().begin(async (transaction) => {
    await transaction`
      SELECT pg_advisory_xact_lock(hashtextextended(${`${clientKey}:${action}`}, 0))
    `;
    await transaction`
      DELETE FROM auth_rate_limits
       WHERE created_at < now() - interval '1 hour'
    `;
    const [count] = await transaction`
      SELECT count(*)::integer AS total
        FROM auth_rate_limits
       WHERE client_key = ${clientKey}
         AND action = ${action}
         AND created_at > now() - interval '1 minute'
    `;
    if (count.total >= 5) {
      return false;
    }
    await transaction`
      INSERT INTO auth_rate_limits(client_key, action)
      VALUES (${clientKey}, ${action})
    `;
    return true;
  });

  if (!allowed) {
    fail(429, "Too many attempts. Please try again later.", {
      retryAfterSeconds: 60,
    });
  }
}

const registerSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  password: z
    .string()
    .min(8)
    .max(72)
    .regex(/[a-z]/, "Include a lowercase letter.")
    .regex(/[A-Z]/, "Include an uppercase letter.")
    .regex(/[0-9]/, "Include a number."),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

const eventSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(4000),
  location: z.string().trim().min(2).max(200),
  startDateTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  endDateTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  capacity: z.coerce.number().int().min(1).max(100000),
  categoryId: z.coerce.number().int().positive(),
});

const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
});

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    fail(400, "Check the highlighted fields.", errors);
  }
  return result.data;
}

export function campusLocalDateTimeToUtc(value: string, zone: string): Date {
  const local = DateTime.fromISO(value, { zone });
  if (
    !local.isValid ||
    local.toFormat("yyyy-MM-dd'T'HH:mm") !== value ||
    local.getPossibleOffsets().length !== 1
  ) {
    fail(
      400,
      "Choose a valid campus local time. Ambiguous or nonexistent daylight-saving times are not accepted.",
    );
  }
  return local.toUTC().toJSDate();
}

function dateToIso(value: Date | string): string {
  return new Date(value).toISOString();
}

function eventDto(row: EventRecord): Record<string, unknown> {
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description,
    location: row.location,
    startDateTime: dateToIso(row.starts_at),
    endDateTime: dateToIso(row.ends_at),
    capacity: Number(row.capacity),
    status: row.status,
    categoryId: Number(row.category_id),
    categoryName: row.category_name,
    organizerId: row.organizer_id,
    organizerName: row.organizer_name,
    registrationCount: Number(row.registration_count ?? 0),
  };
}

function pageSizeFrom(url: URL): number {
  const size = parsePageSize(url.searchParams.get("pageSize"));
  if (size === null) {
    fail(400, "Choose a page size of 10, 25, or 50.");
  }
  return size;
}

function positiveId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    fail(404, "The requested resource was not found.");
  }
  return id;
}

async function getEventForOwner(
  transaction: postgres.TransactionSql,
  eventId: number,
  userId: string,
) {
  const [event] = await transaction`
    SELECT id, title, status, starts_at, starts_at > now() AS is_future,
           capacity, organizer_id
      FROM events
     WHERE id = ${eventId} AND organizer_id = ${userId}::uuid
     FOR UPDATE
  `;
  if (!event) {
    fail(404, "The event was not found.");
  }
  return event;
}

async function createEvent(user: User, body: unknown): Promise<Response> {
  requireRole(user, "Organizer");
  const input = parse(eventSchema, body);
  const zone = timeZone();
  const startsAt = campusLocalDateTimeToUtc(input.startDateTime, zone);
  const endsAt = campusLocalDateTimeToUtc(input.endDateTime, zone);
  if (startsAt >= endsAt) {
    fail(400, "The end date and time must be after the start date and time.");
  }

  const [event] = await db()`
    INSERT INTO events(
      title, description, location, starts_at, ends_at, capacity,
      status, category_id, organizer_id
    )
    SELECT
      ${input.title}, ${input.description}, ${input.location},
      ${startsAt}, ${endsAt}, ${input.capacity}, 'Draft',
      categories.id, ${user.id}::uuid
      FROM categories
     WHERE categories.id = ${input.categoryId}
    RETURNING id
  `;
  if (!event) {
    fail(400, "Select an existing category.");
  }
  return response({ id: Number(event.id), message: "Draft event created." }, 201);
}

async function updateEvent(
  user: User,
  eventId: number,
  body: unknown,
): Promise<Response> {
  requireRole(user, "Organizer");
  const input = parse(eventSchema, body);
  const zone = timeZone();
  const startsAt = campusLocalDateTimeToUtc(input.startDateTime, zone);
  const endsAt = campusLocalDateTimeToUtc(input.endDateTime, zone);
  if (startsAt >= endsAt) {
    fail(400, "The end date and time must be after the start date and time.");
  }

  const result = await db().begin(async (transaction) => {
    const [event] = await transaction`
      SELECT id, status
        FROM events
       WHERE id = ${eventId} AND organizer_id = ${user.id}::uuid
       FOR UPDATE
    `;
    if (!event) {
      fail(404, "The event was not found.");
    }
    if (event.status === "Cancelled") {
      fail(409, "Cancelled events cannot be edited.");
    }
    const [registrationCount] = await transaction`
      SELECT count(*)::integer AS total
        FROM registrations WHERE event_id = ${eventId}
    `;
    if (input.capacity < registrationCount.total) {
      fail(409, "Capacity cannot be lower than the current registration count.");
    }
    const [updated] = await transaction`
      UPDATE events
         SET title = ${input.title},
             description = ${input.description},
             location = ${input.location},
             starts_at = ${startsAt},
             ends_at = ${endsAt},
             capacity = ${input.capacity},
             category_id = ${input.categoryId}
       WHERE id = ${eventId}
         AND EXISTS (SELECT 1 FROM categories WHERE id = ${input.categoryId})
       RETURNING id
    `;
    return updated;
  });
  if (!result) {
    fail(400, "Select an existing category.");
  }
  return response({ message: "Event changes saved." });
}

async function transitionEvent(
  user: User,
  eventId: number,
  action: "publish" | "cancel",
): Promise<Response> {
  requireRole(user, "Organizer");
  const result = await db().begin(async (transaction) => {
    const event = await getEventForOwner(transaction, eventId, user.id);
    if (action === "publish") {
      if (event.status !== "Draft") {
        fail(409, "Only draft events can be published.");
      }
      if (!event.is_future) {
        fail(409, "A draft event can be published only before its start time.");
      }
      await transaction`
        UPDATE events SET status = 'Published' WHERE id = ${eventId}
      `;
      return "Event published.";
    }
    if (
      event.status !== "Published" ||
      !event.is_future
    ) {
      fail(409, "Only a published event that has not started can be cancelled.");
    }
    await transaction`
      UPDATE events SET status = 'Cancelled' WHERE id = ${eventId}
    `;
    return "Event cancelled.";
  });
  return response({ message: result });
}

async function deleteEvent(user: User, eventId: number): Promise<Response> {
  requireRole(user, "Organizer");
  const deleted = await db().begin(async (transaction) => {
    const event = await getEventForOwner(transaction, eventId, user.id);
    if (event.status !== "Draft") {
      fail(409, "Only draft events can be deleted.");
    }
    const [count] = await transaction`
      SELECT count(*)::integer AS total
        FROM registrations WHERE event_id = ${eventId}
    `;
    if (count.total > 0) {
      fail(409, "An event with registrations cannot be deleted.");
    }
    return transaction`
      DELETE FROM events WHERE id = ${eventId} RETURNING id
    `;
  });
  if (deleted.length === 0) {
    fail(404, "The event was not found.");
  }
  return response({ message: "Draft event deleted." });
}

async function registerForEvent(user: User, eventId: number): Promise<Response> {
  const [result] = await db()`
    SELECT try_register_for_event(
      ${user.id}::uuid, ${eventId}
    ) AS outcome
  `;
  const outcomes: Record<string, [number, string]> = {
    not_found: [404, "The event was not found."],
    unavailable: [409, "This event is not open for registration."],
    duplicate: [409, "You are already registered for this event."],
    full: [409, "This event has reached capacity."],
  };
  if (result.outcome !== "success") {
    const [status, message] = outcomes[result.outcome] ?? [
      500,
      "Registration could not be completed.",
    ];
    fail(status, message);
  }
  return response({ message: "Registration confirmed." }, 201);
}

async function categoryMutation(
  method: string,
  user: User,
  segments: string[],
  body: unknown,
): Promise<Response> {
  requireRole(user, "Administrator");
  const id = segments[1] ? positiveId(segments[1]) : undefined;

  if (method === "POST" && !id) {
    const input = parse(categorySchema, body);
    const normalized = input.name.toLocaleUpperCase("en-US");
    const [category] = await db()`
      INSERT INTO categories(name, normalized_name)
      VALUES (${input.name}, ${normalized})
      ON CONFLICT (normalized_name) DO NOTHING
      RETURNING id, name
    `;
    if (!category) {
      fail(409, "A category with this name already exists.");
    }
    return response(category, 201);
  }

  if (!id) {
    fail(404, "The category was not found.");
  }
  if (method === "PUT") {
    const input = parse(categorySchema, body);
    let category;
    try {
      [category] = await db()`
        UPDATE categories
           SET name = ${input.name},
               normalized_name = ${input.name.toLocaleUpperCase("en-US")}
         WHERE id = ${id}
         RETURNING id, name
      `;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error &&
        error.code === "23505") {
        fail(409, "A category with this name already exists.");
      }
      throw error;
    }
    if (!category) {
      fail(404, "The category was not found.");
    }
    return response(category);
  }
  if (method === "DELETE") {
    try {
      const deleted = await db()`
        DELETE FROM categories WHERE id = ${id} RETURNING id
      `;
      if (deleted.length === 0) {
        fail(404, "The category was not found.");
      }
      return response({ message: "Category deleted." });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      if (typeof error === "object" && error !== null && "code" in error &&
        error.code === "23503") {
        fail(409, "A category used by an event cannot be deleted.");
      }
      throw error;
    }
  }
  fail(405, "This method is not supported for categories.");
}

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = normalizePath(url.pathname);
  const segments = path.split("/").filter(Boolean).map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      fail(400, "The request path is invalid.");
    }
  });
  const method = request.method.toUpperCase();
  const body =
    method === "POST" || method === "PUT" || method === "PATCH"
      ? await readJson(request)
      : undefined;

  if (method === "GET" && path === "/config") {
    return response({ timeZone: timeZone() });
  }

  if (method === "POST" && path === "/register") {
    signingKey();
    await rateLimit(request, "register");
    const input = parse(registerSchema, body);
    if (Buffer.byteLength(input.password, "utf8") > 72) {
      fail(400, "The password must be no more than 72 UTF-8 bytes.");
    }
    const email = input.email.trim();
    const normalizedEmail = email.toLocaleLowerCase("en-US");
    const passwordHash = await bcrypt.hash(input.password, 12);
    const [user] = await db()`
      INSERT INTO app_users(id, email, normalized_email, display_name, password_hash)
      VALUES (
        ${crypto.randomUUID()}::uuid, ${email}, ${normalizedEmail},
        ${input.displayName}, ${passwordHash}
      )
      ON CONFLICT (normalized_email) DO NOTHING
      RETURNING id
    `;
    if (!user) {
      fail(409, "An account with this email already exists.");
    }
    return response(
      { user: { displayName: input.displayName, email } },
      201,
      { "set-cookie": await sessionCookie(request, user.id) },
    );
  }

  if (method === "POST" && path === "/login") {
    signingKey();
    await rateLimit(request, "login");
    const input = parse(loginSchema, body);
    if (Buffer.byteLength(input.password, "utf8") > 72) {
      fail(401, "Email or password is incorrect.");
    }
    const [user] = await db()`
      SELECT id, email, display_name, password_hash
        FROM app_users
       WHERE normalized_email = ${input.email.trim().toLocaleLowerCase("en-US")}
    `;
    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      fail(401, "Email or password is incorrect.");
    }
    return response(
      {
        user: { displayName: user.display_name, email: user.email },
      },
      200,
      { "set-cookie": await sessionCookie(request, user.id) },
    );
  }

  if (method === "POST" && path === "/logout") {
    await requireUser(request);
    return response(
      { message: "Signed out." },
      200,
      {
        "set-cookie": `cems_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${
          new URL(request.url).protocol === "https:" ? "; Secure" : ""
        }`,
      },
    );
  }

  if (method === "GET" && path === "/me") {
    const user = await currentUser(request);
    return response({ user });
  }

  if (method === "GET" && path === "/categories") {
    return response(
      await db()`
        SELECT id, name FROM categories ORDER BY name
      `,
    );
  }

  if (method === "GET" && path === "/events") {
    const pageSize = pageSizeFrom(url);
    const search = (url.searchParams.get("search") ?? "").trim();
    if (search.length > 100) {
      fail(400, "Search text must be 100 characters or fewer.");
    }
    const categoryText = url.searchParams.get("categoryId");
    const categoryId = categoryText ? positiveId(categoryText) : undefined;
    const [count] = await db()`
      SELECT count(*)::integer AS total
        FROM events e
       WHERE e.status = 'Published'
         AND e.starts_at > ${new Date()}
         AND (NOT ${Boolean(search)} OR e.title ILIKE ${`%${search}%`} OR e.location ILIKE ${`%${search}%`})
         AND (NOT ${Boolean(categoryId)} OR e.category_id = ${categoryId ?? 0})
    `;
    const totalCount = Number(count.total);
    const pagination = pageWindow(
      totalCount,
      pageSize,
      normalizePage(url.searchParams.get("page")),
    );
    const { currentPage, totalPages } = pagination;
    const events = await db()<EventRecord[]>`
      SELECT e.id, e.title, e.description, e.location, e.starts_at, e.ends_at,
             e.capacity, e.status, e.category_id, e.organizer_id,
             c.name AS category_name, u.display_name AS organizer_name,
             count(r.id)::integer AS registration_count
        FROM events e
        JOIN categories c ON c.id = e.category_id
        JOIN app_users u ON u.id = e.organizer_id
        LEFT JOIN registrations r ON r.event_id = e.id
       WHERE e.status = 'Published'
         AND e.starts_at > ${new Date()}
         AND (NOT ${Boolean(search)} OR e.title ILIKE ${`%${search}%`} OR e.location ILIKE ${`%${search}%`})
         AND (NOT ${Boolean(categoryId)} OR e.category_id = ${categoryId ?? 0})
       GROUP BY e.id, c.name, u.display_name
       ORDER BY e.starts_at, e.id
       LIMIT ${pageSize}
       OFFSET ${pagination.offset}
    `;
    return response({
      events: events.map(eventDto),
      categories: await db()`SELECT id, name FROM categories ORDER BY name`,
      search,
      categoryId: categoryId ?? null,
      currentPage,
      pageSize,
      totalCount,
      totalPages,
      pageSizeOptions: [10, 25, 50],
    });
  }

  if (method === "GET" && segments[0] === "events" && segments.length === 2) {
    const id = positiveId(segments[1]);
    const [event] = await db()<EventRecord[]>`
      SELECT e.id, e.title, e.description, e.location, e.starts_at, e.ends_at,
             e.capacity, e.status, e.category_id, e.organizer_id,
             c.name AS category_name, u.display_name AS organizer_name,
             count(r.id)::integer AS registration_count
        FROM events e
        JOIN categories c ON c.id = e.category_id
        JOIN app_users u ON u.id = e.organizer_id
        LEFT JOIN registrations r ON r.event_id = e.id
       WHERE e.id = ${id}
       GROUP BY e.id, c.name, u.display_name
    `;
    if (!event) {
      fail(404, "The event was not found.");
    }
    const user = await currentUser(request);
    if (event.status === "Draft" && !canViewDraftEvent(user, event.organizer_id)) {
      fail(404, "The event was not found.");
    }
    const [registration] = user
      ? await db()`
          SELECT 1 FROM registrations
           WHERE user_id = ${user.id}::uuid AND event_id = ${id}
        `
      : [];
    return response({
      event: eventDto(event),
      isRegistered: Boolean(registration),
      canRegister:
        event.status === "Published" &&
        new Date(event.starts_at).getTime() > Date.now() &&
        Number(event.registration_count) < Number(event.capacity) &&
        !registration,
    });
  }

  if (method === "POST" && path === "/events") {
    return createEvent(await requireUser(request), body);
  }

  if (method === "GET" && path === "/manage/events") {
    const user = await requireUser(request);
    requireRole(user, "Organizer");
    const events = await db()<EventRecord[]>`
      SELECT e.id, e.title, e.description, e.location, e.starts_at, e.ends_at,
             e.capacity, e.status, e.category_id, e.organizer_id,
             c.name AS category_name, u.display_name AS organizer_name,
             count(r.id)::integer AS registration_count
        FROM events e
        JOIN categories c ON c.id = e.category_id
        JOIN app_users u ON u.id = e.organizer_id
        LEFT JOIN registrations r ON r.event_id = e.id
       WHERE e.organizer_id = ${user.id}::uuid
       GROUP BY e.id, c.name, u.display_name
       ORDER BY e.starts_at, e.id
    `;
    return response({ events: events.map(eventDto) });
  }

  if (method === "GET" && segments[0] === "events" &&
    segments[2] === "registrations" && segments.length === 3) {
    const user = await requireUser(request);
    requireRole(user, "Organizer");
    const id = positiveId(segments[1]);
    const [event] = await db()`
      SELECT id, title, organizer_id, capacity FROM events WHERE id = ${id}
    `;
    if (!event || (event.organizer_id !== user.id && !user.roles.includes("Administrator"))) {
      fail(404, "The event was not found.");
    }
    const registrations = await db()`
      SELECT u.display_name AS "displayName", u.email,
             r.created_at AS "registeredAt"
        FROM registrations r
        JOIN app_users u ON u.id = r.user_id
       WHERE r.event_id = ${id}
       ORDER BY r.created_at, r.id
    `;
    return response({
      event: { id, title: event.title, capacity: Number(event.capacity) },
      registrations,
    });
  }

  if (method === "POST" && segments[0] === "events" &&
    segments[2] === "register" && segments.length === 3) {
    return registerForEvent(await requireUser(request), positiveId(segments[1]));
  }

  if (segments[0] === "events" && segments.length === 2) {
    const user = await requireUser(request);
    const id = positiveId(segments[1]);
    if (method === "PUT") {
      return updateEvent(user, id, body);
    }
    if (method === "DELETE") {
      return deleteEvent(user, id);
    }
  }

  if (method === "POST" && segments[0] === "events" &&
    ["publish", "cancel"].includes(segments[2]) && segments.length === 3) {
    return transitionEvent(
      await requireUser(request),
      positiveId(segments[1]),
      segments[2] as "publish" | "cancel",
    );
  }

  if (method === "GET" && path === "/my/registrations") {
    const user = await requireUser(request);
    const registrations = await db()`
      SELECT r.id, r.created_at AS registered_at,
             e.id AS event_id, e.title, e.location, e.starts_at, e.ends_at,
             e.status, c.name AS category_name
        FROM registrations r
        JOIN events e ON e.id = r.event_id
        JOIN categories c ON c.id = e.category_id
       WHERE r.user_id = ${user.id}::uuid
       ORDER BY r.created_at DESC, r.id DESC
    `;
    return response({ registrations });
  }

  if (method === "POST" && segments[0] === "my" &&
    segments[1] === "registrations" && segments[3] === "cancel") {
    const user = await requireUser(request);
    const eventId = positiveId(segments[2]);
    const removed = await db().begin(async (transaction) => {
      const [event] = await transaction`
        SELECT starts_at > now() AS is_future
          FROM events WHERE id = ${eventId} FOR UPDATE
      `;
      if (!event) {
        fail(404, "The event was not found.");
      }
      if (!event.is_future) {
        fail(409, "A registration can be cancelled only before the event begins.");
      }
      return transaction`
        DELETE FROM registrations
         WHERE user_id = ${user.id}::uuid AND event_id = ${eventId}
         RETURNING id
      `;
    });
    if (removed.length === 0) {
      fail(404, "The registration was not found.");
    }
    return response({ message: "Registration cancelled." });
  }

  if (method === "GET" && path === "/admin/events") {
    const user = await requireUser(request);
    requireRole(user, "Administrator");
    const pageSize = pageSizeFrom(url);
    const [count] = await db()`SELECT count(*)::integer AS total FROM events`;
    const totalCount = Number(count.total);
    const pagination = pageWindow(
      totalCount,
      pageSize,
      normalizePage(url.searchParams.get("page")),
    );
    const { currentPage, totalPages } = pagination;
    const events = await db()<EventRecord[]>`
      SELECT e.id, e.title, e.description, e.location, e.starts_at, e.ends_at,
             e.capacity, e.status, e.category_id, e.organizer_id,
             c.name AS category_name, u.display_name AS organizer_name,
             count(r.id)::integer AS registration_count
        FROM events e
        JOIN categories c ON c.id = e.category_id
        JOIN app_users u ON u.id = e.organizer_id
        LEFT JOIN registrations r ON r.event_id = e.id
       GROUP BY e.id, c.name, u.display_name
       ORDER BY e.starts_at, e.id
       LIMIT ${pageSize}
      OFFSET ${pagination.offset}
    `;
    return response({
      events: events.map(eventDto),
      currentPage,
      pageSize,
      totalCount,
      totalPages,
      resultStart: pagination.resultStart,
      resultEnd: pagination.resultEnd,
    });
  }

  if (method === "POST" && segments[0] === "admin" &&
    segments[1] === "events" && segments[3] === "cancel") {
    const user = await requireUser(request);
    requireRole(user, "Administrator");
    const id = positiveId(segments[2]);
    const [event] = await db()`
      UPDATE events
         SET status = 'Cancelled'
       WHERE id = ${id}
         AND status = 'Published'
         AND starts_at > ${new Date()}
       RETURNING id
    `;
    if (!event) {
      fail(409, "Only a published event that has not started can be cancelled.");
    }
    return response({ message: "Event cancelled." });
  }

  if (method === "GET" && path === "/admin/users") {
    const user = await requireUser(request);
    requireRole(user, "Administrator");
    return response({
      users: await db()`
        SELECT id, email, display_name AS "displayName", roles
          FROM app_users
         ORDER BY display_name, id
      `,
    });
  }

  if (method === "POST" && segments[0] === "admin" &&
    segments[1] === "users" && segments[3] === "organizer") {
    const user = await requireUser(request);
    requireRole(user, "Administrator");
    const targetId = segments[2];
    if (!z.string().uuid().safeParse(targetId).success) {
      fail(404, "The account was not found.");
    }
    const input = parse(z.object({ enabled: z.boolean() }), body);
    const [updated] = input.enabled
      ? await db()`
          UPDATE app_users
             SET roles = CASE WHEN 'Organizer' = ANY(roles)
                              THEN roles
                              ELSE array_append(roles, 'Organizer') END
           WHERE id = ${targetId}::uuid
           RETURNING id
        `
      : await db()`
          UPDATE app_users
             SET roles = array_remove(roles, 'Organizer')
           WHERE id = ${targetId}::uuid
           RETURNING id
        `;
    if (!updated) {
      fail(404, "The account was not found.");
    }
    console.info("CEMS security action", {
      action: "OrganizerRoleUpdated",
      actorId: user.id,
      targetId,
      enabled: input.enabled,
    });
    return response({ message: "Organizer access updated." });
  }

  if (segments[0] === "categories" && method !== "GET") {
    return categoryMutation(method, await requireUser(request), segments, body);
  }

  if (method === "GET" && path === "/") {
    return response({ service: "Campus Events API", status: "ok" });
  }

  fail(404, "The requested resource was not found.");
}

export default async function handler(
  request: Request,
  _context: Context,
): Promise<Response> {
  const requestPath = normalizePath(new URL(request.url).pathname);
  try {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())) {
      ensureSameOrigin(request);
    }
    const result = await route(request);
    console.info("CEMS request", {
      method: request.method,
      path: requestPath,
      status: result.status,
    });
    return result;
  } catch (error) {
    if (error instanceof ApiError) {
      const headers: Record<string, string> =
        error.status === 429
          ? { "retry-after": String((error.details as { retryAfterSeconds?: number })?.retryAfterSeconds ?? 60) }
          : {};
      console.info("CEMS request", {
        method: request.method,
        path: requestPath,
        status: error.status,
      });
      return response(
        {
          error: error.message,
          ...(error.details && error.status !== 429 ? { details: error.details } : {}),
        },
        error.status,
        headers,
      );
    }

    console.error("CEMS request failed", {
      method: request.method,
      path: requestPath,
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return response({ error: "The request could not be completed." }, 500);
  }
}
