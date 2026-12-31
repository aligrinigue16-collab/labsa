import React, { useEffect, useState } from "react";
import { api, t, date, type Editable, type Saved, type Media } from "./client";
const zones = [
  t("Front", "Devant", "الأمام"),
  t("Back", "Dos", "الخلف"),
  t("Left sleeve", "Manche gauche", "الكم الأيسر"),
  t("Right sleeve", "Manche droite", "الكم الأيمن"),
  t("Neck label", "Étiquette", "ملصق الرقبة"),
];
export const zoneLabel = (side: number) => zones[side];
const viewNames: Record<string, string> = {
  front: zones[0],
  back: zones[1],
  left: t("Left", "Gauche", "اليسار"),
  right: t("Right", "Droite", "اليمين"),
};
const fail = t("Try again", "Réessayer", "حاول مجددًا");
const link = (id: string) =>
  api<{ url: string }>("files/" + id).then((data) => data.url);
export function MediaLinks({ media }: { media: Media }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  if (!media.previews.length && !media.designLayers.length) return null;
  async function load() {
    setError(false);
    try {
      setUrls(
        Object.fromEntries(
          await Promise.all(
            media.previews.map(async (p) => [p.view, await link(p.id)]),
          ),
        ),
      );
    } catch {
      setError(true);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>
        {t(
          "Views and originals",
          "Vues et originaux",
          "المعاينات والملفات الأصلية",
        )}
      </summary>
      <div className="views">
        {["front", "back", "left", "right"].map(
          (view) =>
            urls[view] && (
              <figure key={view}>
                <a href={urls[view]} rel="noreferrer">
                  <img
                    src={urls[view]}
                    alt={viewNames[view]}
                    onError={() => setError(true)}
                  />
                </a>
                <figcaption>{viewNames[view]}</figcaption>
              </figure>
            ),
        )}
      </div>
      {media.designLayers.map(({ side, asset, position }) => (
        <button
          className="link"
          key={asset.id}
          onClick={async () => {
            try {
              const a = document.createElement("a");
              a.href = await link(asset.id);
              a.rel = "noreferrer";
              a.click();
            } catch {
              setError(true);
            }
          }}
        >
          ↓ {zoneLabel(side)} #{position + 1} · {asset.width} × {asset.height}{" "}
          px
        </button>
      ))}
      {error && <button onClick={load}>{fail}</button>}
    </details>
  );
}
type Draft = { revision: number; updatedAt: string; data: Editable };
let currentRevision = 0;
export function useDraft(user: string) {
  useEffect(() => {
    currentRevision = 0;
    if (!user) return;
    let timer: number | undefined,
      closed = false,
      busy = false,
      pending = false;
    const status = (message: string) => {
      const label = document.getElementById("saveState");
      if (label && !closed) label.textContent = message;
    };
    async function save() {
      if (closed) return;
      if (busy) {
        pending = true;
        return;
      }
      busy = true;
      const d = window.storefront.design();
      try {
        const result = await api<Draft>(
          "draft",
          { ...d, expectedRevision: currentRevision },
          "PUT",
        );
        if (!closed) {
          currentRevision = result.revision;
          status(
            t(
              "Draft saved online",
              "Brouillon enregistré en ligne",
              "تم حفظ المسودة في الحساب",
            ),
          );
        }
      } catch {
        status(
          t(
            "Draft not synced. Check your account draft or save a version.",
            "Brouillon non synchronisé. Consultez votre compte ou enregistrez une version.",
            "لم تتم المزامنة. راجع مسودة الحساب أو احفظ نسخة.",
          ),
        );
      } finally {
        busy = false;
        if (pending) {
          pending = false;
          void save();
        }
      }
    }
    function changed() {
      clearTimeout(timer);
      timer = window.setTimeout(save, 1400);
    }
    window.addEventListener("studio-change", changed);
    return () => {
      closed = true;
      clearTimeout(timer);
      window.removeEventListener("studio-change", changed);
    };
  }, [user]);
}
export function Resume() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api<Draft | null>("draft")
      .then(setDraft)
      .catch(() => setError(true));
  }, []);
  if (error)
    return (
      <small>
        {t("Draft unavailable", "Brouillon indisponible", "المسودة غير متاحة")}
      </small>
    );
  if (!draft) return null;
  return (
    <button
      className="outline"
      onClick={() => {
        currentRevision = draft.revision;
        window.storefront.edit(draft.data);
      }}
    >
      {t("Resume draft", "Reprendre", "استئناف المسودة")} ·{" "}
      {date(draft.updatedAt)}
    </button>
  );
}
export function History({
  design: d,
  run,
}: {
  design: Saved;
  run: (work: () => Promise<unknown>) => void;
}) {
  const [versions, setVersions] = useState<Saved[]>([]);
  const [error, setError] = useState(false);
  const remove = t("Delete design", "Supprimer la création", "حذف التصميم");
  async function load() {
    try {
      setError(false);
      setVersions(await api<Saved[]>("projects/" + d.projectId + "/versions"));
    } catch {
      setError(true);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>
        {t("Versions and copies", "Versions et copies", "الإصدارات والنسخ")}
      </summary>
      {error && <button onClick={load}>{fail}</button>}
      {versions.slice(1).map((v) => (
        <div className="pair" key={v.id}>
          <span>
            v{v.version} · {date(v.createdAt)}
          </span>
          <button
            className="link"
            onClick={() =>
              run(() =>
                api("designs/" + v.id + "/restore", { baseVersion: d.version }),
              )
            }
          >
            {t("Restore", "Restaurer", "استعادة")}
          </button>
        </div>
      ))}
      <div className="pair">
        <button
          className="link"
          onClick={() => run(() => api("designs/" + d.id + "/duplicate", {}))}
        >
          {t("Duplicate", "Dupliquer", "نسخ")}
        </button>
        <button
          className="link"
          onClick={() => {
            if (confirm(remove + " ?"))
              run(() => api("projects/" + d.projectId, undefined, "DELETE"));
          }}
        >
          {remove}
        </button>
      </div>
    </details>
  );
}
