export interface ReminderJob {
  id: string;
  token: string;
  channel: "email" | "push";
  email: string | null;
  userId: string;
  pharmacyId: string;
  business: string;
  branch: string;
  startsAt: string;
  timezone: string;
  minutes: number;
  subscription: unknown;
}
type Dependencies = {
  rpc: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  sendPush: (
    subscription: unknown,
    payload: string,
    options: Record<string, unknown>,
  ) => Promise<unknown>;
  fetch: typeof fetch;
};
const allowedPush = (subscription: unknown) => {
  try {
    if (
      !subscription ||
      typeof subscription !== "object" ||
      !("endpoint" in subscription) ||
      typeof subscription.endpoint !== "string"
    )
      return false;
    const url = new URL(subscription.endpoint);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443") &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/.test(
        url.hostname,
      )
    );
  } catch {
    return false;
  }
};
async function sameSecret(a: string, b: string) {
  const digest = (s: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  const left = new Uint8Array(x),
    right = new Uint8Array(y);
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index]! ^ right[index]!;
  return difference === 0;
}
export async function dispatchShiftReminders(
  request: Request,
  deps: Dependencies,
): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = request.headers.get("x-reminder-secret");
  if (!secret || secret.length < 40 || secret.length > 200)
    return new Response("Unauthorized", { status: 401 });
  let config: {
    cron_secret: string;
    resend_key: string;
    vapid_public: string;
    vapid_private: string;
    app_origin?: string;
  } | null;
  try {
    config = (await deps.rpc("get_shift_start_delivery_config")) as typeof config;
  } catch {
    return new Response("Channel configuration unavailable", { status: 503 });
  }
  if (!config?.cron_secret || !(await sameSecret(secret, config.cron_secret)))
    return new Response("Unauthorized", { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return new Response("Invalid request", { status: 400 });
  if (body.dryRun === true)
    return Response.json({
      ready: !!(config.resend_key && config.vapid_public && config.vapid_private),
      stages: [60, 30],
      scheduler: "every-minute",
    });
  let jobs: ReminderJob[];
  try {
    const claimed = await deps.rpc("claim_shift_start_deliveries");
    if (!Array.isArray(claimed)) throw new Error("Invalid reminder queue response");
    jobs = claimed as ReminderJob[];
  } catch {
    return new Response("Reminder queue unavailable", { status: 503 });
  }
  let sent = 0,
    failed = 0;
  // Bounded concurrency, independent channel results and short network timeouts keep leases useful.
  for (let start = 0; start < jobs.length; start += 5)
    await Promise.all(
      jobs.slice(start, start + 5).map(async (job) => {
        let delivered = false,
          expired = false,
          error: string | null = null;
        try {
          if (
            !(await deps.rpc("shift_start_delivery_is_current", { _id: job.id, _token: job.token }))
          )
            throw new Error("Reminder assignment is no longer current");
          const origin = new URL(config.app_origin || "https://www.afyadawa.co.tz");
          const url = new URL("/pharmacy", origin);
          url.searchParams.set("id", job.pharmacyId);
          url.hash = "shifts/schedule";
          const at = new Date(job.startsAt).toLocaleString("en-GB", {
            timeZone: job.timezone,
            dateStyle: "full",
            timeStyle: "short",
          });
          const title = `Upcoming shift · ${job.minutes}-minute reminder`;
          const message = `${job.business} · ${job.branch}\nYour scheduled shift starts ${at} (${job.timezone}).\nOpen your schedule: ${url.href}\nThis reminder does not start or end your attendance shift.`;
          if (job.channel === "email") {
            if (!job.email) throw new Error("Email unavailable");
            const response = await deps.fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${config.resend_key}`,
                "Content-Type": "application/json",
                "Idempotency-Key": `shift-start-${job.id}`,
              },
              body: JSON.stringify({
                from: "Afyadawa <info@swahivo.com>",
                to: [job.email],
                subject: title,
                text: message,
              }),
              signal: AbortSignal.timeout(8000),
            });
            if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
          } else {
            if (!allowedPush(job.subscription)) throw new Error("Unsupported push endpoint");
            const topic = job.id.replace(/-/g, "").slice(0, 32);
            await deps.sendPush(
              job.subscription,
              JSON.stringify({
                title,
                body: `${job.business} · ${job.branch}. Shift starts ${at} (${job.timezone}).`,
                url: url.href,
                userId: job.userId,
                tag: `shift-start-${job.id}`,
              }),
              {
                vapidDetails: {
                  subject: "mailto:info@swahivo.com",
                  publicKey: config.vapid_public,
                  privateKey: config.vapid_private,
                },
                TTL: 60,
                urgency: "high",
                topic,
                timeout: 8000,
              },
            );
          }
          delivered = true;
        } catch (cause: unknown) {
          const status =
            cause && typeof cause === "object" && "statusCode" in cause
              ? cause.statusCode
              : undefined;
          expired =
            job.channel === "push" && typeof status === "number" && [404, 410].includes(status);
          error = expired
            ? "Push device expired"
            : (cause instanceof Error ? cause.message : "Delivery failed").slice(0, 300);
        }
        try {
          await deps.rpc("finish_shift_start_delivery", {
            _id: job.id,
            _token: job.token,
            _sent: delivered,
            _error: error,
            _expired: expired,
          });
        } catch {
          /* Lease + stable provider key permit safe recovery; do not log recipient details. */
        }
        if (delivered) sent++;
        else failed++;
      }),
    );
  return Response.json({ sent, failed });
}
