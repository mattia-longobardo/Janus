import { createAuthClient } from "better-auth/client";
import { adminClient, usernameClient } from "better-auth/client/plugins";
import { useCallback, useRef, useSyncExternalStore } from "react";

// The vanilla client, not "better-auth/react": better-auth is a serverExternalPackage (scripts/migrate-auth.mjs needs
// it in the standalone node_modules), so during SSR its React bindings would load a second copy of React from
// node_modules and every hook would crash (`useRef` of null: /settings answered 500, bug #1). The session hook below
// is the same nanostores subscription, written against the app's own React.
const base = createAuthClient({ plugins: [usernameClient(), adminClient()] });

type SessionStore = typeof base.useSession;
type SessionState = ReturnType<SessionStore["get"]>;

function useSession(): SessionState {
  const store: SessionStore = base.useSession;
  const snapshot = useRef(store.get());
  const subscribe = useCallback(
    (onChange: () => void) => {
      const emit = (value: SessionState) => {
        if (snapshot.current === value) return;
        snapshot.current = value;
        onChange();
      };
      emit(store.get());
      return store.listen(emit);
    },
    [store],
  );
  const get = () => snapshot.current;
  // The server renders the store's initial value (no session yet, pending); the client takes over after hydration.
  const initial = (store as unknown as { init?: SessionState }).init ?? snapshot.current;
  return useSyncExternalStore(subscribe, get, () => initial);
}

type AuthClient = Omit<typeof base, "useSession"> & { useSession: typeof useSession };

export const authClient = new Proxy(base, {
  get: (target, prop, receiver) => (prop === "useSession" ? useSession : Reflect.get(target, prop, receiver)),
}) as unknown as AuthClient;
