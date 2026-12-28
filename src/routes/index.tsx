import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import LandingPage from "@/components/landing/LandingPage";
import { PharmacyService } from "@/lib/pharmacy-service";
import { useAuth } from "@/hooks/useAuth";

const title = "Afyadawa - Run Your Pharmacy Smarter with AI";
const description =
  "A complete pharmacy management system for pharmacies, chains and suppliers. Manage stock, sales, prescriptions, expiry, orders and deliveries — online and offline.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
  }),
  component: Home,
});

const stats = { pharmacies: 500, suppliers: 50, medicines: "1M+", accuracy: "98%" };

function Home() {
  const navigate = useNavigate();
  const { user, isSuperAdmin } = useAuth();
  const { data: plans = [] } = useQuery({
    queryKey: ["public-subscription-plans"],
    queryFn: () => PharmacyService.getPlans({ publicOnly: true }),
  });

  const openDashboard = () => {
    if (!user) navigate({ to: "/auth", search: { mode: "signup" } });
    else navigate({ to: isSuperAdmin ? "/admin" : "/account" });
  };

  return (
    <div className="relative">
      <LandingPage
        onOpenDashboard={openDashboard}
        onChoosePlan={(slug, billingCycle) => {
          if (user)
            navigate({
              to: isSuperAdmin ? "/admin" : "/account",
              ...(isSuperAdmin ? {} : { search: { plan: slug, billing: billingCycle } }),
            });
          else
            navigate({
              to: "/auth",
              search: { mode: "signup", plan: slug, billing: billingCycle },
            });
        }}
        onSignIn={() => navigate({ to: "/auth" })}
        isSignedIn={Boolean(user)}
        plans={plans}
        stats={stats}
      />
    </div>
  );
}
