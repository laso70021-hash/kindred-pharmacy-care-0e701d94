-- Native database reminders run independently of browsers. No shifts are auto-closed.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('afyadawa-shift-reminders','*/5 * * * *','SELECT public.shift_reminders();');
