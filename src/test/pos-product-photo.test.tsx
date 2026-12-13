import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { PosProductPhoto } from "@/components/workspace/PosProductPhoto";

afterEach(cleanup);
it("uses the original default photo for missing or failed uploads and retries a new signed URL", () => {
  const view = render(<PosProductPhoto product={{ image_src: null }} />);
  expect(view.container.querySelector("img")).toHaveAttribute(
    "src",
    "/images/default-medicine.jpg",
  );
  view.rerender(<PosProductPhoto product={{ image_src: "/first.png" }} />);
  const photo = view.container.querySelector("img")!;
  expect(photo).toHaveAttribute("src", "/first.png");
  fireEvent.error(photo);
  expect(view.container.querySelector("img")).toHaveAttribute(
    "src",
    "/images/default-medicine.jpg",
  );
  view.rerender(<PosProductPhoto product={{ image_src: "/new.png" }} />);
  expect(view.container.querySelector("img")).toHaveAttribute("src", "/new.png");
});
