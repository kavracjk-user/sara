import { render, screen } from "@testing-library/react";
import { App } from "./App";

test("arranca", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: "SARA" })).toBeInTheDocument();
});
