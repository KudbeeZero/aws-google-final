// Side-effect module, imported by main.tsx after apiBase so the wrapper sees the relative "/api/..." URL first.
import { auth } from "./firebase";
import { withAiAuth } from "./aiAuth";

if (typeof window !== "undefined") {
  window.fetch = withAiAuth(window.fetch.bind(window), async () => {
    await auth.authStateReady();
    const user = auth.currentUser;
    // Anonymous sessions stay on the guest quota: they are free to create, so they must not raise the limit.
    return user && !user.isAnonymous ? user.getIdToken() : null;
  });
}
