export async function resolveEmailRecipientName(email: string): Promise<string | undefined> {
  const { cloudhikeAdmin } = await import("./cloudhike-server-client.server");
  const escaped = email.replace(/[\\%_]/g, "\\$&");
  const { data, error } = await cloudhikeAdmin
    .from("profiles")
    .select("full_name")
    .ilike("email", escaped)
    .limit(1);
  if (error) throw new Error("Could not resolve the email recipient. Please retry.");
  if (data?.[0]?.full_name?.trim()) return data[0].full_name.trim();
  const { data: invitations } = await cloudhikeAdmin
    .from("pharmacy_invites")
    .select("full_name")
    .ilike("email", escaped)
    .order("created_at", { ascending: false })
    .limit(1);
  return invitations?.[0]?.full_name?.trim() || undefined;
}
