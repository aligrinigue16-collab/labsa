import { createClient } from "@supabase/supabase-js";
import type { Design } from "../../../packages/shared/domain.ts";

export type FileInfo = {
  id: string;
  side: number;
  spec: {
    widthCm: number;
    heightCm: number;
    dpi: number;
    lowResolution: boolean;
    placements: {
      centerX: number;
      centerY: number;
      width: number;
      height: number;
      rotation: number;
    }[];
  };
};
export type Editable = Design & {
  projectId?: string;
  baseVersion?: number;
  side?: number;
};
export type Media = {
  previews: { id: string; view: string }[];
  designLayers: {
    side: number;
    position: number;
    asset: { id: string; width: number; height: number; mime: string };
  }[];
};
export type Saved = Omit<Design, "layers"> &
  Media & {
    projectId: string;
    version: number;
    id: string;
    price: number;
    createdAt: string;
    printFiles: FileInfo[];
  };
export type Me = {
  guest: boolean;
  generation: boolean;
  id: string;
  role: "customer" | "admin" | "atelier" | "creator" | "super_admin";
  profile: { name: string } | null;
  designs: Saved[];
  ateliers: { id: string; name: string; capacity: number; fee: number }[];
};
export type Order = {
  cancellationRequestedAt?: string;
  id: string;
  createdAt: string;
  status: string;
  actions: string[];
  events: { status: string; at: string; note?: string }[];
  total?: number;
  deliveryFee?: number;
  address?: {
    name: string;
    phone: string;
    city?: string;
    region: string;
    street: string;
  };
  job?: {
    id: string;
    stage: string;
    photos: { id: string }[];
    atelierId: string;
    fee: number;
    deadline: string;
    fabric: string;
    method: string;
  };
  items: (Media & { description: string; qty: number; files: FileInfo[] })[];
};
export type Line = {
  key: string;
  qty: number;
  size: string;
  id?: number;
  designId?: string;
  gsm?: number;
  snapshot?: Design;
};
declare global {
  interface Window {
    lebsaOrigin?: string;
    storefront: {
      cart(): Line[];
      restoreCart(items: unknown[]): void;
      bag(): void;
      design(): Editable;
      saved(value: Saved): void;
      edit(value: Design): void;
      put(d: Saved): void;
      sync(key: string, id: string): void;
      clear(lines: Line[]): void;
      toast(message: string): void;
    };
    signedIn?: boolean;
    lebsaAI?: (
      prompt: string,
      options: { model: string },
    ) => Promise<{ src: string }>;
    puter?: {
      ai: {
        txt2img: (
          prompt: string,
          options: { model: string },
        ) => Promise<{ src: string }>;
      };
    };
  }
}

export const lang = localStorage.getItem("lebsa.language") || "en";
export const t = (en: string, fr: string, ar: string) =>
  lang === "ar" ? ar : lang === "fr" ? fr : en;
export const date = (iso: string) =>
  new Date(iso).toLocaleString(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const apiOrigin = import.meta.env.VITE_API_ORIGIN || "";
if (
  apiOrigin &&
  (new URL(apiOrigin).origin !== apiOrigin || !apiOrigin.startsWith("https://"))
)
  throw Error("Invalid API origin");
window.lebsaOrigin = apiOrigin;
window.dispatchEvent(new Event("catalogue-ready"));
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const VITE_ENABLE_PUTER = import.meta.env.VITE_ENABLE_PUTER;
export const auth = url && key ? createClient(url, key).auth : null;
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const session = (await auth?.getSession())?.data.session;
  if (!session)
    throw Error(
      t("Sign in again.", "Reconnectez-vous.", "سجّل الدخول من جديد."),
    );
  const response = await fetch(apiOrigin + "/api/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errors: Record<number, string> = {
      400: t(
        "Check the form and design layers.",
        "Vérifiez le formulaire et les calques.",
        "تحقّق من البيانات وطبقات التصميم.",
      ),
      403: t("Access denied.", "Accès refusé.", "الوصول مرفوض."),
      404: t(
        "Item unavailable for this account.",
        "Article indisponible pour ce compte.",
        "العنصر غير متاح لهذا الحساب.",
      ),
      409: t(
        "Details changed or capacity reached. Refresh before retrying.",
        "Données modifiées ou capacité atteinte. Actualisez la page.",
        "تغيّرت البيانات أو اكتملت الطاقة. حدّث الصفحة.",
      ),
      413: t(
        "Design too large. Reduce the image size.",
        "Réduisez la taille des images.",
        "حجم التصميم كبير. صغّر الصور.",
      ),
      422: t(
        "Invalid image. Try another file.",
        "Image invalide. Essayez un autre fichier.",
        "صورة غير صالحة. جرّب ملفًا آخر.",
      ),
      429: t(
        "Too many requests. Try again in a minute.",
        "Réessayez dans une minute.",
        "أعد المحاولة بعد دقيقة.",
      ),
    };
    throw Error(
      errors[response.status] ??
        t(
          "Service unavailable.",
          "Service indisponible.",
          "الخدمة غير متوفرة.",
        ),
    );
  }
  return response.json();
}

export async function generate(
  provider: NonNullable<Window["lebsaAI"]>,
  record: typeof api,
  prompt: string,
  options: { model: string },
) {
  const { id } = await record<{ id: string }>("usage", {
    model: options.model,
  });
  let state = "failed";
  try {
    const response = await provider(prompt, options);
    if (!response.src) throw Error("bad_image");
    state = "completed";
    return response;
  } finally {
    await record("usage/" + id, { state }, "PATCH").catch(() =>
      window.storefront.toast(
        t(
          "Usage update failed.",
          "Suivi indisponible.",
          "تعذّر تحديث الاستهلاك.",
        ),
      ),
    );
  }
}
export let recovering = false;
auth?.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") {
    recovering = true;
    location.hash = "account";
  }
  if (event === "SIGNED_OUT" || event === "USER_UPDATED") recovering = false;
  window.signedIn = !!session && !session.user.is_anonymous;
});
if (VITE_ENABLE_PUTER === "true" && auth)
  window.lebsaAI = (prompt, options) =>
    generate((p, o) => window.puter!.ai.txt2img(p, o), api, prompt, options);
