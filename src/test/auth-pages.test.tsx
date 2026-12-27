import { QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  resend: vi.fn(),
  onAuthStateChange: vi.fn((callback: (event: string, session: null) => void) => {
    callback("INITIAL_SESSION", null);
    return { data: { subscription: { unsubscribe() {} } } };
  }),
}));
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: true,
  SUPABASE_NOT_CONFIGURED: "",
  supabase: { auth },
}));

import { AuthProvider } from "@/lib/auth/auth-context";
import { Route as Login } from "@/routes/login";
import { Route as Signup } from "@/routes/signup";

function open(path: "/login" | "/signup") {
  const root = createRootRoute();
  const tree = root.addChildren(
    [Login, Signup].map((route, i) => {
      const id = i === 0 ? "/login" : "/signup";
      return createRoute({
        getParentRoute: () => root,
        path: id,
        component: route.options.component!,
      });
    }),
  );
  // The pages read their own search params through the generated route ids.
  Login.useSearch = (() => ({})) as typeof Login.useSearch;
  const router = createRouter({
    routeTree: tree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("sign in", () => {
  it("shows a readable error for wrong credentials", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    open("/login");
    await screen.findByLabelText("Email address");
    type("Email address", "a@b.co");
    type(/^Password$/, "wrong-password");
    fireEvent.click(screen.getByRole("button", { name: /^Sign in/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("do not match");
  });
  it("asks for an email before sending a reset link", async () => {
    open("/login");
    fireEvent.click(await screen.findByRole("button", { name: "Forgot password?" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your email");
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("sign up", () => {
  const fill = (confirm: string) => {
    type("Full name", "Asha Rao");
    type("Email address", "asha@example.org");
    type(/^Password$/, "long-password");
    type("Confirm password", confirm);
    fireEvent.click(screen.getByRole("button", { name: /Create account/ }));
  };
  it("rejects mismatched passwords without calling Supabase", async () => {
    open("/signup");
    await screen.findByLabelText("Full name");
    fill("different-password");
    expect(screen.getByRole("alert")).toHaveTextContent("do not match");
    expect(auth.signUp).not.toHaveBeenCalled();
  });
  it("tells the user to confirm their email when no session is returned", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    open("/signup");
    await screen.findByLabelText("Full name");
    fill("long-password");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Check your inbox"));
  });
});
