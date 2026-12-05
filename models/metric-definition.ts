import { HTTPError } from "nitro/h3";
import { createHash } from "node:crypto";
import { and, count, eq, gte, lt, or, sql } from "drizzle-orm";
import { database } from "@/database";
import { analyticsEvent, metricDefinition, metricAggregate } from "@/database/schema";
import {
  metricSchema,
  type MetricInput,
  type RangeInput,
} from "@/schemas/insight";
import type { Application } from "@/utils/constant";
export async function rawCreateMetricManagement(
  input: MetricInput,
  application: Application,
) {
  const [created] = await database
    .insert(metricDefinition)
    .values({ ...input, application })
    .returning();
  return created;
}
export async function rawListMetricsManagement(application: Application) {
  return database
    .select()
    .from(metricDefinition)
    .where(
      and(
        eq(metricDefinition.application, application),
        eq(metricDefinition.isActive, true),
      ),
    )
    .orderBy(metricDefinition.key)
    .limit(1000);
}
export async function rawCalculateMetricManagement(
  id: string,
  range: RangeInput,
  application: Application,
) {
  const [metric] = await database
    .select()
    .from(metricDefinition)
    .where(
      and(
        eq(metricDefinition.id, id),
        eq(metricDefinition.application, application),
        eq(metricDefinition.isActive, true),
      ),
    )
    .limit(1);
  if (!metric)
    throw new HTTPError({
      status: 404,
      message: "metric_not_found",
    });
  const configuration = metricSchema.parse({
    ...metric,
    configuration: metric.configuration,
  }).configuration;
  const event = analyticsEvent;
  const field = configuration.field ?? null;
  const denominator = configuration.denominatorEventName ?? null;
  const primaryCondition = eq(event.name, metric.eventName);
  const denominatorCondition = eq(event.name, sql`${denominator}::text`);
  const number = sql`case when jsonb_typeof(${event.properties}->${field}::text) = 'number'
    then (${event.properties}->>${field}::text)::numeric end`;
  const aggregates = {
    count: count(),
    unique: sql`count(distinct coalesce(${event.userId}::text, ${event.anonymousId}))`,
    sum: sql`sum(${number})`,
    average: sql`avg(${number})`,
    minimum: sql`min(${number})`,
    maximum: sql`max(${number})`,
    ratio: sql`(count(*) filter (where ${primaryCondition}))::numeric /
      nullif(count(*) filter (where ${denominatorCondition}),0)`,
  };
  const aggregate = aggregates[metric.aggregation];
  if (!aggregate)
    throw new HTTPError({
      status: 422,
      message: "unsupported_metric_aggregation",
    });
  const [result] = await database.select({ value: sql<string>`coalesce(${aggregate},0)::text`, samples: count() })
    .from(event).where(and(
      eq(event.application, application), gte(event.occurredAt, range.from), lt(event.occurredAt, range.to),
      metric.aggregation === "ratio" ? or(primaryCondition, denominatorCondition) : primaryCondition,
    ));
  if (!result) throw new Error("metric_aggregate_missing");
  const dimensionHash = createHash("sha256").update("{}").digest("hex");
  const [saved] = await database
    .insert(metricAggregate)
    .values({
      metricId: id,
      periodStart: range.from,
      periodEnd: range.to,
      dimensions: {},
      dimensionHash,
      value: result.value,
      sampleCount: result.samples,
    })
    .onConflictDoUpdate({
      target: [
        metricAggregate.metricId,
        metricAggregate.periodStart,
        metricAggregate.periodEnd,
        metricAggregate.dimensionHash,
      ],
      set: {
        value: result.value,
        sampleCount: result.samples,
        calculatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}
