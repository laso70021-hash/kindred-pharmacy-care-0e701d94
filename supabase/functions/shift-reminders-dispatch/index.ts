import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import * as webPush from "npm:web-push@4.0.0";
import { dispatchShiftReminders } from "./processor.ts";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
Deno.serve((request: Request) =>
  dispatchShiftReminders(request, {
    rpc: async (name: string, args = {}) => {
      const { data, error } = await db.rpc(name, args);
      if (error) throw new Error("Reminder database operation failed");
      return data;
    },
    sendPush: (subscription: unknown, payload: string, options: unknown) =>
      webPush.sendNotification(subscription, payload, options),
    fetch,
  }),
);
