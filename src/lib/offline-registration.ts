/** Keep service-worker integration separate from the transaction-review UI. */
export const loadOfflineRegistrar = () => import("virtual:pwa-register");
