import { HTTPError } from "nitro/h3"
import { and, count, desc, eq, gte, lt, sql } from "drizzle-orm"
import { database } from "@/database"
import { analyticsEvent } from "@/database/schema"
import { type Application } from "@/utils/constant"
import { type EventInput, type PageInput, type RangeInput } from "@/schemas/insight"
import { sanitizeInsightData } from "@/utils/privacy"
import { page } from "@/services/query"

export async function rawRecordEvent(
  input: EventInput,
  application: Application,
  subject: string,
) {
  const [created] = await database
    .insert(analyticsEvent)
    .values({
      ...input,
      properties: sanitizeInsightData(input.properties),
      application,
      anonymousId: subject,
    })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [existing] = await database
    .select()
    .from(analyticsEvent)
    .where(
      and(
        eq(analyticsEvent.application, application),
        eq(analyticsEvent.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);
  if (!existing || existing.anonymousId !== subject)
    throw new HTTPError({
      status: 409,
      message: "event_conflict",
    });
  return existing;
}

export async function rawListMyEvents(input: PageInput, application: Application, subject: string) {
  const where = and(eq(analyticsEvent.application, application), eq(analyticsEvent.anonymousId, subject), input.name ? eq(analyticsEvent.name, input.name) : undefined)
  const [data, totals] = await Promise.all([
    database.select().from(analyticsEvent).where(where).orderBy(desc(analyticsEvent.occurredAt), desc(analyticsEvent.id)).limit(input.limit).offset(input.offset),
    database.select({ total: count() }).from(analyticsEvent).where(where),
  ])
  return page(data, Number(totals[0]?.total ?? 0), input)
}

export async function rawListEventsManagement(input: PageInput, application: Application) {
  const where = and(
    eq(analyticsEvent.application, application),
    input.name ? eq(analyticsEvent.name, input.name) : undefined,
  );
  const [data, totals] = await Promise.all([
    database
      .select()
      .from(analyticsEvent)
      .where(where)
      .orderBy(desc(analyticsEvent.occurredAt), desc(analyticsEvent.id))
      .limit(input.limit)
      .offset(input.offset),
    database.select({ total: count() }).from(analyticsEvent).where(where),
  ]);
  return page(data, Number(totals[0]?.total ?? 0), input);
}

export async function rawAnalyticsSummaryManagement(
  input: RangeInput,
  application: Application,
) {
  const event = analyticsEvent;
  const day = sql<Date>`date_trunc('day', ${event.occurredAt} at time zone 'UTC')`;
  const rows = await database.select({
    name: event.name, day, events: count(),
    users: sql<number>`count(distinct coalesce(${event.userId}::text, ${event.anonymousId}))::int`,
  }).from(event).where(and(
    eq(event.application, application), gte(event.occurredAt, input.from), lt(event.occurredAt, input.to),
    input.name == null ? undefined : eq(event.name, input.name),
  )).groupBy(event.name, day).orderBy(day, event.name);
  return { data: rows, from: input.from, to: input.to, timezone: "UTC" };
}
