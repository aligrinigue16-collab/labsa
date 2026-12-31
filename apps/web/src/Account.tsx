import React, { useState } from "react";
import { api, auth, t, type Me } from "./client";
const sent = t(
  "Check your email for a link.",
  "Consultez votre boîte mail.",
  "تحقق من بريدك الإلكتروني.",
);
const failed = t(
  "Request failed. Try again later.",
  "Réessayez plus tard.",
  "تعذّر الطلب. أعد المحاولة لاحقًا.",
);
export function EmailLinks() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(button: HTMLButtonElement, recover: boolean) {
    const field = button.form?.elements.namedItem("email") as HTMLInputElement;
    if (!field.reportValidity() || !auth) return;
    const email = field.value.trim();
    setBusy(true);
    try {
      const { error } = recover
        ? await auth.resetPasswordForEmail(email, {
            redirectTo: location.origin + "/",
          })
        : await auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: location.origin + "/" },
          });
      setMessage(error ? failed : sent);
    } catch {
      setMessage(failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="pair">
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={(e) => send(e.currentTarget, true)}
        >
          {t("Forgot password?", "Mot de passe oublié ?", "نسيت كلمة المرور؟")}
        </button>
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={(e) => send(e.currentTarget, false)}
        >
          {t(
            "Resend verification",
            "Renvoyer le lien",
            "إعادة إرسال رابط التأكيد",
          )}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </>
  );
}
export function Reset({ done }: { done: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="box"
      onSubmit={async (e) => {
        e.preventDefault();
        const password = String(new FormData(e.currentTarget).get("password"));
        setBusy(true);
        try {
          const result = await auth!.updateUser({ password });
          if (result.error) throw result.error;
          done();
        } catch {
          setError(failed);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {t("New password", "Nouveau mot de passe", "كلمة مرور جديدة")}
        <input
          required
          minLength={8}
          name="password"
          type="password"
          autoComplete="new-password"
        />
      </label>
      <button className="primary" disabled={busy}>
        {t("Change password", "Modifier le mot de passe", "تغيير كلمة المرور")}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export function Profile({
  me,
  run,
}: {
  me: Me;
  run: (work: () => Promise<unknown>) => void;
}) {
  return (
    <details className="box">
      <summary>
        {t("Profile", "Profil", "الملف الشخصي")} {me.profile?.name}
      </summary>
      <small>ID · {me.id}</small>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const name = new FormData(e.currentTarget).get("displayName");
          run(() => api("me", { name }, "PATCH"));
        }}
      >
        <label>
          {t("Display name", "Nom affiché", "الاسم المعروض")}
          <input
            name="displayName"
            autoComplete="name"
            minLength={2}
            maxLength={100}
            defaultValue={me.profile?.name}
            required
          />
        </label>
        <button className="dark">
          {t("Save profile", "Enregistrer le profil", "حفظ الملف الشخصي")}
        </button>
      </form>
    </details>
  );
}
