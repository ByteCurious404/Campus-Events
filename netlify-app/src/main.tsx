import React, { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { DateTime } from "luxon";
import { safeReturnPath } from "./redirect.ts";
import "./style.css";

type User = {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
};

type Category = { id: number; name: string };

type CampusEvent = {
  id: number;
  title: string;
  description: string;
  location: string;
  startDateTime: string;
  endDateTime: string;
  capacity: number;
  status: "Draft" | "Published" | "Cancelled";
  categoryId: number;
  categoryName: string;
  organizerId: string;
  organizerName: string;
  registrationCount: number;
};

type EventPage = {
  events: CampusEvent[];
  categories: Category[];
  currentPage: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  search: string;
  categoryId: number | null;
};

type Registration = {
  id: number;
  registered_at: string;
  event_id: number;
  title: string;
  location: string;
  starts_at: string;
  ends_at: string;
  status: string;
  category_name: string;
};

type ApiResult<T> = T & { message?: string; error?: string };

async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResult<T>> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const result = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: "same-origin",
  });
  if (result.status === 401 && path !== "/login" && path !== "/register") {
    const requestedPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.href = `/login?returnTo=${encodeURIComponent(requestedPath)}`;
  }
  const text = await result.text();
  let content: ApiResult<T>;
  if (!text) {
    throw new Error("The server returned an empty response.");
  }
  try {
    content = JSON.parse(text) as ApiResult<T>;
  } catch {
    if (!result.ok) {
      throw new Error(`Request failed (${result.status}).`);
    }
    throw new Error("The server returned an invalid response.");
  }
  if (!result.ok) {
    throw new Error(content.error ?? `Request failed (${result.status}).`);
  }
  return content;
}

function formatDate(value: string, zone: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
    ...options,
  }).format(new Date(value));
}

function localInput(value: string, zone: string): string {
  return DateTime.fromISO(value).setZone(zone).toFormat("yyyy-MM-dd'T'HH:mm");
}

function LinkButton({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a className="button secondary" href={href}>
      {children}
    </a>
  );
}

function Message({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  if (error) {
    return <p className="notice error" role="alert">{error}</p>;
  }
  if (success) {
    return <p className="notice success" role="status">{success}</p>;
  }
  return null;
}

function EventCard({
  event,
  zone,
}: {
  event: CampusEvent;
  zone: string;
}) {
  return (
    <article className="event-card">
      <p className="eyebrow">{event.categoryName}</p>
      <h2><a href={`/events/${event.id}`}>{event.title}</a></h2>
      <p>{event.description}</p>
      <dl className="event-meta compact">
        <div><dt>When</dt><dd>{formatDate(event.startDateTime, zone)}</dd></div>
        <div><dt>Where</dt><dd>{event.location}</dd></div>
      </dl>
      <p className="card-footer">Organized by {event.organizerName}</p>
    </article>
  );
}

function EventList({
  user,
  zone,
}: {
  user: User | null;
  zone: string;
}) {
  const params = new URLSearchParams(window.location.search);
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [categoryId, setCategoryId] = useState(params.get("categoryId") ?? "");
  const [page, setPage] = useState<EventPage | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<EventPage>(`/events${window.location.search}`)
      .then(setPage)
      .catch((reason: Error) => setError(reason.message));
  }, []);

  function navigate(nextPage: number) {
    const next = new URLSearchParams();
    if (search.trim()) next.set("search", search.trim());
    if (categoryId) next.set("categoryId", categoryId);
    if (params.get("pageSize")) next.set("pageSize", params.get("pageSize")!);
    if (nextPage > 1) next.set("page", String(nextPage));
    const query = next.toString();
    window.location.href = `/${query ? `?${query}` : ""}`;
  }

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Campus life, in one place</p>
        <h1>Find your next campus event.</h1>
        <p>Explore what’s happening, reserve your place, and stay connected with campus.</p>
        {user?.roles.includes("Organizer") && (
          <LinkButton href="/manage/new">Create an event</LinkButton>
        )}
      </section>
      <section aria-labelledby="events-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Explore</p>
            <h2 id="events-heading">Upcoming events</h2>
          </div>
          {page && <span className="muted">{page.totalCount} events</span>}
        </div>
        <form className="filter-form" onSubmit={(event) => {
          event.preventDefault();
          navigate(1);
        }}>
          <label>
            Search events
            <input
              maxLength={100}
              name="search"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Title or location"
              value={search}
            />
          </label>
          <label>
            Category
            <select
              onChange={(event) => setCategoryId(event.target.value)}
              value={categoryId}
            >
              <option value="">All categories</option>
              {page?.categories?.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label>
            Page size
            <select
              defaultValue={String(Number(params.get("pageSize")) || 10)}
              onChange={(event) => {
                const next = new URLSearchParams(window.location.search);
                next.set("pageSize", event.target.value);
                window.location.href = `/?${next.toString()}`;
              }}
            >
              {[10, 25, 50].map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
          <button type="submit">Search</button>
        </form>
        <Message error={error} />
        {!page && !error && <p>Loading events…</p>}
        {page && page.events.length === 0 && (
          <p className="empty-state">No upcoming events match your search.</p>
        )}
        {page && page.events.length > 0 && (
          <div className="event-grid">
            {page.events.map((event) => (
              <EventCard key={event.id} event={event} zone={zone} />
            ))}
          </div>
        )}
        {page && page.totalPages > 1 && (
          <nav className="pagination" aria-label="Event result pages">
            <button disabled={page.currentPage <= 1} onClick={() => navigate(page.currentPage - 1)}>
              Previous
            </button>
            <span>Page {page.currentPage} of {page.totalPages}</span>
            <button disabled={page.currentPage >= page.totalPages} onClick={() => navigate(page.currentPage + 1)}>
              Next
            </button>
          </nav>
        )}
      </section>
    </>
  );
}

function AccountForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const returnTo = new URLSearchParams(window.location.search).get("returnTo");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    try {
      await api(`/` + mode, { method: "POST", body: JSON.stringify(body) });
      window.location.href = safeReturnPath(returnTo, window.location.origin);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="form-card narrow">
      <p className="eyebrow">Campus Events</p>
      <h1>{mode === "login" ? "Sign in" : "Create your account"}</h1>
      <Message error={error} />
      <form className="stack-form" onSubmit={submit}>
        {mode === "register" && (
          <label>
            Display name
            <input autoComplete="name" maxLength={100} name="displayName" required />
          </label>
        )}
        <label>
          Email
          <input autoComplete="email" maxLength={254} name="email" required type="email" />
        </label>
        <label>
          Password
          <input
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            maxLength={72}
            minLength={mode === "login" ? 1 : 8}
            name="password"
            required
            type="password"
          />
        </label>
        {mode === "register" && (
          <p className="field-hint">Use at least 8 characters, including uppercase, lowercase, and a number.</p>
        )}
        <button disabled={busy} type="submit">{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
      </form>
      <p className="muted">
        {mode === "login"
          ? <>New here? <a href={`/register${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`}>Create an account</a>.</>
          : <>Already registered? <a href={`/login${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`}>Sign in</a>.</>}
      </p>
    </section>
  );
}

function EventDetails({
  id,
  user,
  zone,
}: {
  id: number;
  user: User | null;
  zone: string;
}) {
  const [data, setData] = useState<{ event: CampusEvent; isRegistered: boolean; canRegister: boolean } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    try {
      setData(await api(`/events/${id}`));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load event.");
    }
  }

  useEffect(() => { void refresh(); }, [id]);

  async function register() {
    setError("");
    setMessage("");
    try {
      const result = await api(`/events/${id}/register`, { method: "POST", body: "{}" });
      setMessage(result.message ?? "Registration confirmed.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Registration failed.");
    }
  }

  if (!data) return <Message error={error || undefined} />;
  const { event } = data;
  return (
    <article className="detail-card">
      <a href="/">← All events</a>
      <p className="eyebrow">{event.categoryName} · {event.status}</p>
      <h1>{event.title}</h1>
      <dl className="event-meta">
        <div><dt>Starts</dt><dd>{formatDate(event.startDateTime, zone)}</dd></div>
        <div><dt>Ends</dt><dd>{formatDate(event.endDateTime, zone)}</dd></div>
        <div><dt>Location</dt><dd>{event.location}</dd></div>
        <div><dt>Organizer</dt><dd>{event.organizerName}</dd></div>
        <div><dt>Capacity</dt><dd>{event.registrationCount} of {event.capacity} registered</dd></div>
      </dl>
      <h2>About this event</h2>
      <p className="event-description">{event.description}</p>
      <Message error={error || undefined} success={message || undefined} />
      {data.isRegistered && <p className="notice success">You are registered for this event.</p>}
      {data.canRegister && user && (
        <button onClick={register}>Register for this event</button>
      )}
      {data.canRegister && !user && (
        <LinkButton href={`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
          Sign in to register
        </LinkButton>
      )}
      {event.status === "Cancelled" && <p className="notice error">This event has been cancelled.</p>}
      {event.status === "Published" && !data.canRegister && !data.isRegistered && (
        <p className="muted">Registration is unavailable or the event is full.</p>
      )}
    </article>
  );
}

type EventDraft = {
  title: string;
  description: string;
  location: string;
  startDateTime: string;
  endDateTime: string;
  capacity: number;
  categoryId: number;
};

function EventForm({
  categories: initialCategories,
  zone,
  event,
}: {
  categories: Category[];
  zone: string;
  event?: CampusEvent;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [categories, setCategories] = useState(initialCategories);
  const [draft, setDraft] = useState<EventDraft>(() => ({
    title: event?.title ?? "",
    description: event?.description ?? "",
    location: event?.location ?? "",
    startDateTime: event ? localInput(event.startDateTime, zone) : "",
    endDateTime: event ? localInput(event.endDateTime, zone) : "",
    capacity: event?.capacity ?? 1,
    categoryId: event?.categoryId ?? categories[0]?.id ?? 0,
  }));
  const [loadedEvent, setLoadedEvent] = useState(event);

  useEffect(() => {
    if (initialCategories.length > 0) return;
    api<Category[]>("/categories")
      .then((result) => {
        setCategories(result);
        setDraft((current) => ({
          ...current,
          categoryId: current.categoryId || result[0]?.id || 0,
        }));
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);

  useEffect(() => {
    if (event || !window.location.pathname.endsWith("/edit")) return;
    api<{ events: CampusEvent[] }>("/manage/events")
      .then((result) => {
        const id = Number(window.location.pathname.split("/")[2]);
        const match = result.events.find((item) => item.id === id);
        if (!match) throw new Error("The event was not found.");
        if (match.status === "Cancelled") throw new Error("Cancelled events cannot be edited.");
        setLoadedEvent(match);
        setDraft({
          title: match.title,
          description: match.description,
          location: match.location,
          startDateTime: localInput(match.startDateTime, zone),
          endDateTime: localInput(match.endDateTime, zone),
          capacity: match.capacity,
          categoryId: match.categoryId,
        });
      })
      .catch((reason: Error) => setError(reason.message));
  }, [event, zone]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const edit = Boolean(loadedEvent);
    try {
      await api(edit ? `/events/${loadedEvent?.id}` : "/events", {
        method: edit ? "PUT" : "POST",
        body: JSON.stringify(draft),
      });
      window.location.href = "/manage";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the event.");
    } finally {
      setBusy(false);
    }
  }

  function update<K extends keyof EventDraft>(key: K, value: EventDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <section className="form-card">
      <a href="/manage">← Manage events</a>
      <h1>{loadedEvent ? "Edit event" : "Create an event"}</h1>
      <p className="muted">New events start as Drafts. Choose campus local time for the schedule.</p>
      <Message error={error} />
      <form className="stack-form" onSubmit={submit}>
        <label>Title
          <input maxLength={120} minLength={3} onChange={(e) => update("title", e.target.value)} required value={draft.title} />
        </label>
        <label>Description
          <textarea maxLength={4000} minLength={10} onChange={(e) => update("description", e.target.value)} required rows={6} value={draft.description} />
        </label>
        <label>Location
          <input maxLength={200} minLength={2} onChange={(e) => update("location", e.target.value)} required value={draft.location} />
        </label>
        <div className="form-grid">
          <label>Start date and time
            <input onChange={(e) => update("startDateTime", e.target.value)} required type="datetime-local" value={draft.startDateTime} />
          </label>
          <label>End date and time
            <input onChange={(e) => update("endDateTime", e.target.value)} required type="datetime-local" value={draft.endDateTime} />
          </label>
        </div>
        <div className="form-grid">
          <label>Capacity
            <input max={100000} min={1} onChange={(e) => update("capacity", Number(e.target.value))} required type="number" value={draft.capacity} />
          </label>
          <label>Category
            <select onChange={(e) => update("categoryId", Number(e.target.value))} required value={draft.categoryId}>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
        </div>
        <div className="form-actions">
          <button disabled={busy || categories.length === 0} type="submit">{busy ? "Saving…" : "Save draft"}</button>
          <LinkButton href="/manage">Cancel</LinkButton>
        </div>
      </form>
    </section>
  );
}

function EventManagement({
  zone,
  initialEvents,
}: {
  zone: string;
  initialEvents?: CampusEvent[];
}) {
  const [events, setEvents] = useState<CampusEvent[] | null>(initialEvents ?? null);
  const [error, setError] = useState("");

  async function refresh() {
    try {
      const result = await api<{ events: CampusEvent[] }>("/manage/events");
      setEvents(result.events);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load events.");
    }
  }

  useEffect(() => { if (!initialEvents) void refresh(); }, []);

  async function action(path: string, method: string, confirmText: string) {
    if (!window.confirm(confirmText)) return;
    setError("");
    try {
      await api(path, { method, ...(method === "POST" ? { body: "{}" } : {}) });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Action failed.");
    }
  }

  return (
    <section>
      <div className="section-heading">
        <div><p className="eyebrow">Organizer workspace</p><h1>Manage events</h1></div>
        <LinkButton href="/manage/new">Create event</LinkButton>
      </div>
      <Message error={error} />
      {!events && <p>Loading events…</p>}
      {events?.length === 0 && <p className="empty-state">You haven’t created any events yet.</p>}
      <div className="management-list">
        {events?.map((event) => (
          <article className="management-card" key={event.id}>
            <div className="section-heading">
              <div>
                <p className="eyebrow">{event.categoryName} · {event.status}</p>
                <h2><a href={`/events/${event.id}`}>{event.title}</a></h2>
              </div>
              <span>{event.registrationCount}/{event.capacity} registered</span>
            </div>
            <p>{formatDate(event.startDateTime, zone)} · {event.location}</p>
            <div className="event-actions">
              {event.status !== "Cancelled" && <LinkButton href={`/manage/${event.id}/edit`}>Edit</LinkButton>}
              <LinkButton href={`/events/${event.id}/registrations`}>Roster</LinkButton>
              {event.status === "Draft" && (
                <>
                  <button onClick={() => void action(`/events/${event.id}/publish`, "POST", "Publish this event?")}>Publish</button>
                  <button className="danger secondary" onClick={() => void action(`/events/${event.id}`, "DELETE", "Delete this draft?")}>Delete draft</button>
                </>
              )}
              {event.status === "Published" && (
                <button className="danger secondary" onClick={() => void action(`/events/${event.id}/cancel`, "POST", "Cancel this event?")}>Cancel event</button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Roster({ id, zone }: { id: number; zone: string }) {
  const [result, setResult] = useState<{
    event: { title: string; capacity: number };
    registrations: { displayName: string; email: string; registeredAt: string }[];
  } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{
      event: { title: string; capacity: number };
      registrations: { displayName: string; email: string; registeredAt: string }[];
    }>(`/events/${id}/registrations`)
      .then(setResult)
      .catch((reason: Error) => setError(reason.message));
  }, [id]);
  return (
    <section className="detail-card">
      <a href="/manage">← Manage events</a>
      <h1>Registration roster</h1>
      {error && <Message error={error} />}
      {result && <>
        <h2>{result.event.title}</h2>
        <p>
          {result.registrations.length} registered ·{" "}
          {result.event.capacity - result.registrations.length} places remaining
          of {result.event.capacity}
        </p>
        {result.registrations.length === 0
          ? <p>No participants have registered.</p>
          : <div className="table-scroll"><table>
            <thead><tr><th>Name</th><th>Email</th><th>Registered</th></tr></thead>
            <tbody>{result.registrations.map((item) => (
              <tr key={`${item.email}-${item.registeredAt}`}>
                <td>{item.displayName}</td><td>{item.email}</td><td>{formatDate(item.registeredAt, zone)}</td>
              </tr>
            ))}</tbody>
          </table></div>}
      </>}
    </section>
  );
}

function MyRegistrations({ zone }: { zone: string }) {
  const [registrations, setRegistrations] = useState<Registration[] | null>(null);
  const [error, setError] = useState("");
  async function refresh() {
    try {
      const result = await api<{ registrations: Registration[] }>("/my/registrations");
      setRegistrations(result.registrations);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load registrations.");
    }
  }
  useEffect(() => { void refresh(); }, []);
  async function cancel(eventId: number) {
    if (!window.confirm("Cancel your registration?")) return;
    try {
      await api(`/my/registrations/${eventId}/cancel`, { method: "POST", body: "{}" });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel registration.");
    }
  }
  return (
    <section>
      <p className="eyebrow">Participant</p>
      <h1>My registrations</h1>
      <Message error={error} />
      {!registrations && !error && <p>Loading registrations…</p>}
      {registrations?.length === 0 && <p className="empty-state">You haven’t registered for any events.</p>}
      <div className="management-list">
        {registrations?.map((item) => (
          <article className="management-card" key={item.id}>
            <p className="eyebrow">{item.category_name} · {item.status}</p>
            <h2><a href={`/events/${item.event_id}`}>{item.title}</a></h2>
            <p>{formatDate(item.starts_at, zone)} · {item.location}</p>
            {new Date(item.starts_at) > new Date() && (
              <button className="danger secondary" onClick={() => void cancel(item.event_id)}>Cancel registration</button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function AdminEvents({ zone }: { zone: string }) {
  const [events, setEvents] = useState<CampusEvent[] | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [resultStart, setResultStart] = useState(0);
  const [resultEnd, setResultEnd] = useState(0);
  async function refresh() {
    setError("");
    try {
      const result = await api<{
        events: CampusEvent[];
        currentPage: number;
        totalPages: number;
        totalCount: number;
        resultStart: number;
        resultEnd: number;
      }>(`/admin/events?page=${page}&pageSize=${pageSize}`);
      setEvents(result.events);
      setPage(result.currentPage);
      setTotalPages(result.totalPages);
      setTotalCount(result.totalCount);
      setResultStart(result.resultStart);
      setResultEnd(result.resultEnd);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load events.");
    }
  }
  useEffect(() => { void refresh(); }, [page, pageSize]);
  async function cancel(id: number) {
    if (!window.confirm("Cancel this event?")) return;
    try {
      await api(`/admin/events/${id}/cancel`, { method: "POST", body: "{}" });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel event.");
    }
  }
  return (
    <section>
      <h2>Event oversight</h2>
      <Message error={error} />
      <label>
        Events per page
        <select
          value={pageSize}
          onChange={(event) => {
            setPage(1);
            setPageSize(Number(event.target.value));
          }}
        >
          {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      <p className="muted">
        Showing {resultStart}–{resultEnd} of {totalCount} events
      </p>
      {events?.length === 0 && (
        <p className="empty-state">No events are available for oversight.</p>
      )}
      <div className="management-list">
        {events?.map((event) => (
          <article className="management-card" key={event.id}>
            <p className="eyebrow">{event.status} · {event.categoryName}</p>
            <h3><a href={`/events/${event.id}`}>{event.title}</a></h3>
            <p>{formatDate(event.startDateTime, zone)} · {event.organizerName} · {event.registrationCount}/{event.capacity}</p>
            {event.status === "Published" && new Date(event.startDateTime) > new Date() &&
              <button className="danger secondary" onClick={() => void cancel(event.id)}>Cancel event</button>}
          </article>
        ))}
      </div>
      {events && events.length > 0 && <nav className="pagination" aria-label="Administrator event pages">
        <button disabled={page <= 1} onClick={() => setPage(1)}>First</button>
        <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <span>Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
        <button disabled={page >= totalPages} onClick={() => setPage(totalPages)}>Last</button>
      </nav>}
    </section>
  );
}

type AdminUser = { id: string; email: string; displayName: string; roles: string[] };

function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState("");
  async function refresh() {
    try {
      const result = await api<{ users: AdminUser[] }>("/admin/users");
      setUsers(result.users);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load accounts.");
    }
  }
  useEffect(() => { void refresh(); }, []);
  async function setOrganizer(user: AdminUser, enabled: boolean) {
    try {
      await api(`/admin/users/${user.id}/organizer`, {
        method: "POST",
        body: JSON.stringify({ enabled }),
      });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update access.");
    }
  }
  return (
    <section>
      <h2>Organizer access</h2>
      <Message error={error} />
      <div className="table-scroll"><table>
        <thead><tr><th>Account</th><th>Roles</th><th>Organizer access</th></tr></thead>
        <tbody>{users?.map((user) => {
          const enabled = user.roles.includes("Organizer");
          return <tr key={user.id}>
            <td>{user.displayName}<br /><span className="muted">{user.email}</span></td>
            <td>{user.roles.length ? user.roles.join(", ") : "Participant"}</td>
            <td><button className="secondary" onClick={() => void setOrganizer(user, !enabled)}>
              {enabled ? "Remove Organizer" : "Grant Organizer"}
            </button></td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>
  );
}

function AdminCategories() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState("");
  async function refresh() {
    try {
      setCategories(await api<Category[]>("/categories"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load categories.");
    }
  }
  useEffect(() => { void refresh(); }, []);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await api("/categories", {
        method: "POST",
        body: JSON.stringify({ name: form.get("name") }),
      });
      formElement.reset();
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create category.");
    }
  }
  async function rename(category: Category) {
    const name = window.prompt("Category name", category.name)?.trim();
    if (!name || name === category.name) return;
    try {
      await api(`/categories/${category.id}`, { method: "PUT", body: JSON.stringify({ name }) });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update category.");
    }
  }
  async function remove(category: Category) {
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    try {
      await api(`/categories/${category.id}`, { method: "DELETE" });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete category.");
    }
  }
  return (
    <section>
      <h2>Event categories</h2>
      <Message error={error} />
      <form className="inline-form" onSubmit={add}>
        <label>New category <input maxLength={80} minLength={1} name="name" required /></label>
        <button type="submit">Add category</button>
      </form>
      <ul className="category-list">
        {categories?.map((category) => (
          <li key={category.id}>
            <span>{category.name}</span>
            <div className="event-actions">
              <button className="secondary" onClick={() => void rename(category)}>Rename</button>
              <button className="danger secondary" onClick={() => void remove(category)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AdminPage({ zone }: { zone: string }) {
  const section = new URLSearchParams(window.location.search).get("section") ?? "events";
  return (
    <>
      <p className="eyebrow">Administration</p>
      <h1>Campus oversight</h1>
      <nav className="tab-nav" aria-label="Administrator sections">
        <a aria-current={section === "events" ? "page" : undefined} href="/admin">Events</a>
        <a aria-current={section === "users" ? "page" : undefined} href="/admin?section=users">Organizer access</a>
        <a aria-current={section === "categories" ? "page" : undefined} href="/admin?section=categories">Categories</a>
      </nav>
      {section === "users" ? <AdminUsers /> : section === "categories" ? <AdminCategories /> : <AdminEvents zone={zone} />}
    </>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [zone, setZone] = useState("UTC");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api<{ user: User | null }>("/me"), api<{ timeZone: string }>("/config")])
      .then(([session, config]) => {
        setUser(session.user);
        setZone(config.timeZone);
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setReady(true));
  }, []);

  const path = window.location.pathname;
  const eventMatch = path.match(/^\/events\/(\d+)$/);
  const rosterMatch = path.match(/^\/events\/(\d+)\/registrations$/);
  const editorMatch = path.match(/^\/manage\/(\d+)\/edit$/);
  let content: React.ReactNode;

  if (!ready) {
    content = <p>Loading Campus Events…</p>;
  } else if (error) {
    content = <Message error={error} />;
  } else if (path === "/login" || path === "/register") {
    content = <AccountForm mode={path === "/login" ? "login" : "register"} />;
  } else if (eventMatch) {
    content = <EventDetails id={Number(eventMatch[1])} user={user} zone={zone} />;
  } else if (rosterMatch) {
    content = <Roster id={Number(rosterMatch[1])} zone={zone} />;
  } else if (path === "/manage") {
    content = <EventManagement zone={zone} />;
  } else if (path === "/manage/new") {
    content = <EventForm categories={[]} zone={zone} />;
  } else if (editorMatch) {
    content = <EventForm categories={[]} zone={zone} />;
  } else if (path === "/my-registrations") {
    content = <MyRegistrations zone={zone} />;
  } else if (path === "/admin") {
    content = <AdminPage zone={zone} />;
  } else {
    content = <EventList user={user} zone={zone} />;
  }

  async function logout() {
    try {
      await api("/logout", { method: "POST", body: "{}" });
      window.location.href = "/";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign out.");
    }
  }

  return (
    <>
      <header className="site-header">
        <nav className="site-nav" aria-label="Main navigation">
          <a className="brand" href="/">Campus Events</a>
          <div className="nav-links">
            <a href="/">Browse</a>
            {user?.roles.includes("Organizer") && <a href="/manage">Manage events</a>}
            {user && <a href="/my-registrations">My registrations</a>}
            {user?.roles.includes("Administrator") && <a href="/admin">Administration</a>}
          </div>
          <div className="account-nav">
            {user ? <>
              <span className="signed-in">Signed in as {user.displayName}</span>
              <button className="link-button" onClick={() => void logout()}>Sign out</button>
            </> : <>
              <a href="/login">Sign in</a>
              <a className="button" href="/register">Create account</a>
            </>}
          </div>
        </nav>
      </header>
      <main className="page-shell">{content}</main>
      <footer className="site-footer">
        <span>Campus Events Management System</span>
        <span>Times shown in {zone}</span>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>,
);
