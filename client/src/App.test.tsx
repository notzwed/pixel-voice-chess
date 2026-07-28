import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";

describe("application shell", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => cleanup());

  it("renders the home page with both playable modes", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: /pixel voice chess/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /gioca contro il bot/i })).toHaveAttribute(
      "href",
      "/bot"
    );
    expect(screen.getByRole("link", { name: /gioca online/i })).toHaveAttribute(
      "href",
      "/online"
    );
  });

  it("switches the full home interface to English", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByRole("link", { name: /play against the bot/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /local stockfish/i })).toBeInTheDocument();
    expect(screen.getByText(/voice audio is never recorded/i)).toBeInTheDocument();
  });
});
