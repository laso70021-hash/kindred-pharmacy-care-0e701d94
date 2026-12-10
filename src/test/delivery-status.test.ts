import { expect, it } from "vitest";
import { deliveryProgress, externalShipmentOptions } from "@/lib/delivery-status";
it("offers pre-shipment, transit and final-mile stages without reopening terminal shipments", () => {
  expect(externalShipmentOptions("pending")).toEqual([
    "ready_for_pickup",
    "picked_up",
    "in_transit",
    "delayed",
  ]);
  expect(externalShipmentOptions("in_transit", "local_facility")).toContain("arrived");
  expect(externalShipmentOptions("arrived", "delivery_attempted")).toContain("arrived");
  expect(externalShipmentOptions("failed", "failed")).toEqual(["returning"]);
  expect(externalShipmentOptions("returning", "returning")).toEqual(["returned"]);
  expect(externalShipmentOptions("returned", "returned")).toEqual([]);
  expect(externalShipmentOptions("delivered", "delivered")).toEqual([]);
});
it("resumes delayed shipments from their last actual stage and never shows an exception as completed", () => {
  expect(externalShipmentOptions("in_transit", "delayed")).toContain("in_transit");
  expect(externalShipmentOptions("pending", "delayed")).not.toContain("delivered");
  expect(deliveryProgress("in_transit", "local_facility")).toBe(4);
  for (const status of ["delayed", "delivery_attempted", "failed", "returning", "returned"])
    expect(deliveryProgress("in_transit", status)).toBe(-1);
  expect(deliveryProgress("pickup")).toBe(1);
});
