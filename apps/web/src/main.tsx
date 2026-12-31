import { GraphicJobs } from "./GraphicJobs";
import { History, Resume, useDraft, MediaLinks } from "./Designs";
import { Profile, Reset, EmailLinks } from "./Account";
import { recovering } from "./client";
import { canDesign, isAdmin } from "../../../packages/shared/domain.ts";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  api,
  auth,
  date,
  lang,
  t,
  type Me,
  type Order,
  type Saved,
} from "./client";
import { Ateliers, Files, Orders } from "./Orders";
import {
  regions,
  colors,
  design,
  type Design,
} from "../../../packages/shared/domain.ts";
import "./style.css";

document.documentElement.lang = lang;
document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
const account = t("My account", "Mon compte", "حسابي");
const saveLabel = t("Save online", "Enregistrer en ligne", "حفظ في الحساب");
const checkout = t(
  "Cash on delivery",
  "Paiement à la livraison",
  "الدفع عند الاستلام",
);
const wait = t("Please wait…", "Veuillez patienter…", "يرجى الانتظار…");
const login = t("Sign in", "Connexion", "تسجيل الدخول");
const register = t("Create account", "Créer un compte", "إنشاء حساب");
const again = t("Refresh", "Actualiser", "تحديث");
const titles: Record<string, string> = { account, checkout, save: saveLabel };
const route = () => location.hash.slice(1).split("/")[0];
const shop = () => window.storefront;

function Tools() {
  return (
    <div className="wrap tools">
      <span>
        {t(
          "Delivery across Tunisia",
          "Livraison en Tunisie",
          "التوصيل في تونس",
        )}
      </span>
      <a href="#account">{account}</a>
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => {
          localStorage.setItem("lebsa.language", e.target.value);
          if (route() === "studio" || route() === "save")
            localStorage.setItem(
              "lebsa.draft",
              JSON.stringify(shop().design()),
            );
          location.reload();
        }}
      >
        <option value="en">EN</option>
        <option value="fr">FR</option>
        <option value="ar">عربي</option>
      </select>
    </div>
  );
}

function Login() {
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!auth)
    return (
      <p className="box">
        {t(
          "Online accounts require Supabase configuration. You can still save drafts on this device.",
          "Configurez Supabase pour les comptes. Les brouillons locaux restent disponibles.",
          "الحسابات تتطلب إعداد Supabase. يمكنك حفظ المسودات على هذا الجهاز.",
        )}
      </p>
    );
  return (
    <form
      className="box"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const input = {
          email: String(data.get("email")),
          password: String(data.get("password")),
        };
        setBusy(true);
        setMessage("");
        try {
          const { data, error } = await (creating
            ? auth!.signUp(input)
            : auth!.signInWithPassword(input));
          if (error) throw error;
          if (!data.session)
            setMessage(
              t(
                "Check your email to confirm your account.",
                "Confirmez le compte par e-mail.",
                "تحقق من بريدك لتأكيد حسابك.",
              ),
            );
        } catch {
          setMessage(
            t(
              "Check your email, password and connection.",
              "Vérifiez vos identifiants et votre connexion.",
              "تحقّق من البريد وكلمة المرور والاتصال.",
            ),
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {t("Email", "E-mail", "البريد الإلكتروني")}
        <input required autoComplete="email" name="email" type="email" />
      </label>
      <label>
        {t("Password", "Mot de passe", "كلمة المرور")}
        <input
          required
          name="password"
          type="password"
          minLength={6}
          autoComplete={creating ? "new-password" : "current-password"}
        />
      </label>
      {message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>
        {busy ? wait : creating ? register : login}
      </button>
      <button
        type="button"
        onClick={() => {
          setCreating(!creating);
          setMessage("");
        }}
      >
        {creating ? login : register}
      </button>
      {route() === "checkout" && (
        <button
          className="outline"
          disabled={busy}
          type="button"
          onClick={async () => {
            setBusy(true);
            try {
              const { error } = await auth!.signInAnonymously();
              if (error) throw error;
            } catch {
              setMessage(
                t(
                  "Guest checkout unavailable",
                  "Commande invité indisponible",
                  "طلب الضيف غير متاح",
                ),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("Continue as guest", "Continuer en invité", "المتابعة كضيف")}
        </button>
      )}
      <EmailLinks />
    </form>
  );
}

type Cart = { revision: number; items: unknown[] };
function SavedBag() {
  const [bag, setBag] = useState<Cart>();
  useEffect(() => {
    api<Cart>("cart")
      .then(setBag)
      .catch(() => {});
  }, []);
  if (!bag?.items.length) return null;
  return (
    <button
      className="outline"
      onClick={() => {
        shop().restoreCart(bag.items);
        location.hash = "checkout";
      }}
    >
      {t(
        "Replace local bag with saved bag",
        "Remplacer le panier local par le panier enregistré",
        "استبدال السلة المحلية بالسلة المحفوظة",
      )}{" "}
      · {bag.items.length}
    </button>
  );
}
type Quote = {
  deliveryFee: number;
  total: number;
  lines: { description: string; price: number; qty: number }[];
};
function Checkout({ userId }: { userId: string }) {
  const [lines] = useState(() => shop().cart());
  const [prior, setPrior] = useState(0);
  const [revision, setRevision] = useState<number>();
  const [quote, setQuote] = useState<Quote>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const items = () =>
    lines.map((i) => ({
      designId: i.designId,
      product: i.id,
      gsm: i.gsm,
      size: i.size,
      qty: i.qty,
    }));
  async function prepare() {
    setBusy(true);
    try {
      for (const item of lines) {
        if (item.designId || item.id != null) continue;
        if (!item.snapshot)
          throw Error(
            t(
              "Remove the old preview and recreate it in Studio.",
              "Retirez cet ancien aperçu et recréez-le dans le studio.",
              "أزل المعاينة القديمة وأعد إنشاءها في الاستوديو.",
            ),
          );
        const saved = await api<Saved>("designs", item.snapshot);
        item.designId = saved.id;
        shop().sync(item.key, saved.id);
      }
      const cart = await api<Cart>("cart");
      setPrior(cart.revision);
      const matches =
        cart.items.length === lines.length &&
        lines.every((i) =>
          cart.items.some(
            (raw: any) =>
              i.qty === raw.qty &&
              i.size === raw.size &&
              (i.designId
                ? i.designId === raw.designId
                : i.id === raw.product && (!i.gsm || i.gsm === raw.gsm)),
          ),
        );
      if (matches) setRevision(cart.revision);
      else if (
        !cart.items.length ||
        sessionStorage.getItem("lebsa.bag." + userId) === String(cart.revision)
      ) {
        const updated = await api<Cart>(
          "cart",
          { revision: cart.revision, items: items() },
          "PUT",
        );
        setRevision(updated.revision);
        sessionStorage.setItem("lebsa.bag." + userId, String(updated.revision));
      }
      setQuote(await api<Quote>("quote", { items: items() }));
      setMessage("");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (lines.length && !lines.some((i) => i.snapshot)) void prepare();
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!quote || busy) return;
    const payload = {
      address: Object.fromEntries(new FormData(e.currentTarget)),
      items: items(),
      expectedTotal: quote.total,
    };
    setBusy(true);
    try {
      // Persist only a fingerprint and retry key. A lost response must not duplicate COD orders.
      const fingerprint = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(JSON.stringify(payload)),
          ),
        ),
      ).join("-");
      const storageKey = "lebsa.checkout." + userId;
      const last = JSON.parse(localStorage.getItem(storageKey) || "null");
      const key =
        last?.fingerprint === fingerprint ? last.key : crypto.randomUUID();
      const cartRevision =
        last?.fingerprint === fingerprint ? last.cartRevision : revision;
      localStorage.setItem(
        storageKey,
        JSON.stringify({ key, fingerprint, cartRevision }),
      );
      const result = await api<{ id: string }>("orders", {
        ...payload,
        key,
        cartRevision,
      });
      shop().clear(lines);
      localStorage.removeItem(storageKey);
      location.hash = "account";
      shop().toast(
        t("Order received", "Commande reçue", "تم استلام الطلب") +
          " #" +
          result.id.slice(0, 8),
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="box">
      <button className="link" onClick={() => shop().bag()}>
        {t("Edit bag", "Modifier le panier", "تعديل السلة")}
      </button>
      {!lines.length ? (
        <a href="#shop">{t("Shop drops", "Voir la boutique", "تسوّق")}</a>
      ) : quote ? (
        <form onSubmit={submit}>
          {!revision && (
            <button
              type="button"
              className="outline"
              onClick={async () => {
                try {
                  const updated = await api<Cart>(
                    "cart",
                    { revision: prior, items: items() },
                    "PUT",
                  );
                  setRevision(updated.revision);
                  sessionStorage.setItem(
                    "lebsa.bag." + userId,
                    String(updated.revision),
                  );
                } catch (e) {
                  setMessage((e as Error).message);
                }
              }}
            >
              {t(
                "Replace saved bag",
                "Remplacer le panier enregistré",
                "استبدال السلة المحفوظة",
              )}
            </button>
          )}
          {quote.lines.map((i, k) => (
            <div key={k} className="pair">
              <span>
                {i.qty} × {i.description}
              </span>
              <b>{Number((i.qty * i.price).toFixed(3))} TND</b>
            </div>
          ))}
          <div className="pair">
            <span>{t("Delivery", "Livraison", "التوصيل")}</span>
            <b>{quote.deliveryFee} TND</b>
          </div>
          <h3>Total · {quote.total} TND</h3>
          <label>
            {t("Full name", "Nom complet", "الاسم الكامل")}
            <input
              name="name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
          <label>
            {t("Phone", "Téléphone", "الهاتف")} (+216)
            <input
              name="phone"
              type="tel"
              autoComplete="tel-national"
              required
              pattern="[2-579][0-9]{7}"
              maxLength={8}
              dir="ltr"
            />
          </label>
          <label>
            {t("Governorate", "Gouvernorat", "الولاية")}
            <select name="region" required defaultValue="">
              <option value="">—</option>
              {regions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            {t("City", "Ville", "المدينة")}
            <input
              name="city"
              autoComplete="address-level2"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
          <label>
            {t("Street", "Rue", "الشارع")}
            <input
              name="street"
              autoComplete="street-address"
              minLength={5}
              maxLength={250}
              required
            />
          </label>
          <button disabled={busy} className="primary">
            {busy ? wait : t("Place order", "Commander", "تأكيد الطلب")} ·{" "}
            {quote.total} TND
          </button>
        </form>
      ) : (
        <button disabled={busy} className="dark" onClick={prepare}>
          {busy
            ? wait
            : t(
                "Save designs and review",
                "Enregistrer et vérifier",
                "حفظ التصاميم والمراجعة",
              )}
        </button>
      )}
      {message && <p role="alert">{message}</p>}
    </div>
  );
}

function Dashboard({ page }: { page: string }) {
  const [data, setData] = useState<{ me: Me; orders: Order[] }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(work?: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work?.();
      const me = await api<Me>("me");
      const orders = page === "account" ? await api<Order[]>("orders") : [];
      setData({ me, orders });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const me = data?.me;
  return (
    <>
      <div className="pair">
        <button className="link" disabled={busy} onClick={() => run()}>
          {again}
        </button>
        <button onClick={() => auth!.signOut()}>
          {t("Sign out", "Déconnexion", "تسجيل الخروج")}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">{wait}</p>}
      {me && data && (
        <fieldset disabled={busy} className="stack">
          {page !== "account" && !canDesign(me.role) ? (
            <a href="#account">{account}</a>
          ) : page === "checkout" ? (
            <Checkout userId={me.id} />
          ) : page === "save" ? (
            <div className="box">
              <p>
                {t(
                  "Save a new version in your account.",
                  "Enregistrez une nouvelle version dans votre compte.",
                  "احفظ نسخة قابلة للتعديل في حسابك.",
                )}
              </p>
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    const snapshot = shop().design();
                    const parsed = design.safeParse(snapshot);
                    if (!parsed.success)
                      throw Error(
                        t(
                          "Add valid text or artwork first.",
                          "Ajoutez un texte ou un motif valide.",
                          "أضف نصًا أو صورة صالحة.",
                        ),
                      );
                    shop().saved(
                      await api<Saved>("designs", {
                        ...parsed.data,
                        projectId: snapshot.projectId,
                        baseVersion: snapshot.baseVersion,
                      }),
                    );
                    location.hash = "account";
                  })
                }
              >
                {saveLabel}
              </button>
            </div>
          ) : (
            <>
              {me.guest ? (
                <p>
                  {t(
                    "Keep this session to track guest orders.",
                    "Gardez cette session pour suivre vos commandes invité.",
                    "احتفظ بالجلسة لمتابعة طلبات الضيف.",
                  )}
                </p>
              ) : (
                <Profile me={me} run={run} />
              )}
              {canDesign(me.role) && <SavedBag />}
              {isAdmin(me.role) && <Ateliers me={me} run={run} />}
              {canDesign(me.role) && (
                <section className="stack">
                  <div className="pair">
                    <h2>
                      {t("Saved designs", "Créations", "تصاميمي")} ·{" "}
                      {me.designs.length}
                    </h2>
                    <a href="#studio" className="link">
                      + {t("Design Studio", "Studio", "الاستوديو")}
                    </a>
                  </div>
                  <Resume />
                  {me.generation && <GraphicJobs />}
                  {me.designs.map((d) => (
                    <article key={d.id} className="box">
                      <div className="pair">
                        <h3>
                          {d.kind ? "Hoodie" : "T-shirt"} · {colors[d.shade]} ·{" "}
                          {d.size}
                        </h3>
                        <b>{d.price} TND</b>
                      </div>
                      <small>
                        v{d.version} · {date(d.createdAt)} · {d.gsm} g/m² ·{" "}
                        {d.method}
                      </small>
                      <MediaLinks media={d} />
                      <History design={d} run={run} />
                      <Files files={d.printFiles} />
                      <div className="pair">
                        <button
                          className="outline"
                          onClick={() =>
                            run(async () =>
                              shop().edit(await api<Design>("designs/" + d.id)),
                            )
                          }
                        >
                          {t("Edit", "Modifier", "تعديل")}
                        </button>
                        <button
                          className="primary"
                          onClick={() => shop().put(d)}
                        >
                          {t("Add to bag", "Ajouter au panier", "أضف للسلة")}
                        </button>
                      </div>
                    </article>
                  ))}
                </section>
              )}
              <Orders orders={data.orders} me={me} run={run} />
            </>
          )}
        </fieldset>
      )}
    </>
  );
}

function App() {
  const [page, setPage] = useState(route);
  const [reset, setReset] = useState(recovering);
  const [user, setUser] = useState("");
  useDraft(user);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    function change() {
      setPage(route());
      setVersion((v) => v + 1);
    }
    window.addEventListener("hashchange", change);
    window.addEventListener("bag-review", change);
    const sub = auth?.onAuthStateChange((event, session) => {
      setUser(session?.user.id ?? "");
      if (event === "PASSWORD_RECOVERY") setReset(true);
      if (event === "SIGNED_OUT") setReset(false);
    });
    return () => {
      sub?.data.subscription.unsubscribe();
      window.removeEventListener("hashchange", change);
      window.removeEventListener("bag-review", change);
    };
  }, []);
  if (!Object.hasOwn(titles, page)) return null;
  return (
    <main className="wrap portal tw:mx-auto">
      <a href="#studio" className="link">
        {t("Design Studio", "Studio", "الاستوديو")}
      </a>
      <h1>{titles[page]}</h1>
      {reset && user ? (
        <Reset done={() => setReset(false)} />
      ) : user ? (
        <Dashboard key={user + version} page={page} />
      ) : (
        <Login />
      )}
    </main>
  );
}
createRoot(document.getElementById("tools")!).render(<Tools />);
createRoot(document.getElementById("account")!).render(<App />);
