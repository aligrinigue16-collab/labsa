import React, { useEffect, useState, useRef } from "react";
import { api, t, date } from "./client";
import { zoneLabel } from "./Designs";
type Job = { id: string; prompt: string; createdAt: string; status: string };
const stages: Record<string, string> = {
  QUEUED: t("Queued", "En attente", "في الانتظار"),
  RUNNING: t("Generating", "En cours", "قيد الإنشاء"),
  COMPLETED: t("Ready", "Prêt", "جاهز"),
  FAILED: t("Failed", "Échec", "فشل"),
};
export function GraphicJobs() {
  const [jobs, setJobs] = useState<Job[]>([]),
    [prompt, setPrompt] = useState(""),
    [previous, setPrevious] = useState(""),
    [reference, setReference] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [image, setImage] = useState(""),
    [zone, setZone] = useState(0);
  const key = useRef(crypto.randomUUID());
  const pending = jobs.some((j) => ["QUEUED", "RUNNING"].includes(j.status));
  async function refresh() {
    try {
      setJobs(await api<Job[]>("generations"));
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [pending]);
  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [prompt, reference, previous]);
  return (
    <details className="box">
      <summary>
        {t("AI print studio", "Motifs par IA", "رسومات بالذكاء الاصطناعي")}
      </summary>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage("");
          try {
            await api("generations", {
              key: key.current,
              prompt,
              reference: reference || undefined,
              previous: previous || undefined,
            });
            key.current = crypto.randomUUID();
            await refresh();
          } catch (err) {
            setMessage((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {t(
            "Describe the print or edit",
            "Décrire le motif ou la modification",
            "صف الرسم أو التعديل",
          )}
          <input
            dir="auto"
            required
            minLength={2}
            maxLength={1000}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </label>
        <label>
          {t("Reference image", "Image de référence", "صورة مرجعية")}
          <input
            key={previous}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              setPrevious("");
              setReference("");
              if (!f) return;
              if (f.size > 12 * 1024 * 1024) {
                setMessage("12 MiB max");
                return;
              }
              const reader = new FileReader();
              setBusy(true);
              reader.onload = () => setReference(String(reader.result));
              reader.onloadend = () => setBusy(false);
              reader.readAsDataURL(f);
            }}
          />
        </label>
        {previous && (
          <button type="button" onClick={() => setPrevious("")}>
            {t("Remove reference", "Retirer la référence", "إزالة المرجع")} #
            {previous.slice(0, 8)}
          </button>
        )}
        <small>
          {t(
            "Sends your prompt and reference to OpenAI. Uses paid credits.",
            "Votre texte et votre image seront envoyés à OpenAI. Crédits payants.",
            "يرسل النص والصورة إلى OpenAI ويستهلك رصيدًا مدفوعًا.",
          )}
        </small>
        <button disabled={busy || pending} className="primary">
          {t("Generate print", "Créer le motif", "إنشاء الرسم")}
        </button>
      </form>
      {message && <p role="alert">{message}</p>}
      {image && (
        <div className="stack">
          <img
            style={{ maxWidth: "100%" }}
            src={image}
            alt={t("Print", "Motif", "الرسم")}
          />
          <select
            aria-label={t("Placement", "Position", "الموضع")}
            value={zone}
            onChange={(e) => setZone(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <option key={i} value={i}>
                {zoneLabel(i)}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              const d = window.storefront.design();
              while (d.layers.length < 5) d.layers.push([]);
              const list = d.layers[zone];
              if (list.length >= 10)
                return setMessage(
                  t(
                    "Remove a layer first",
                    "Retirez un calque",
                    "احذف طبقة أولا",
                  ),
                );
              list.push({ src: image, x: 500, y: 430, scale: 34, angle: 0 });
              d.side = zone;
              window.storefront.edit(d);
              window.dispatchEvent(new Event("studio-change"));
            }}
          >
            {t("Add to design", "Ajouter au design", "أضف للتصميم")}
          </button>
        </div>
      )}
      {jobs.map((j) => (
        <article className="stack" key={j.id}>
          <small>
            {date(j.createdAt)} · {stages[j.status]}
          </small>
          <p dir="auto">{j.prompt}</p>
          <button
            onClick={() => {
              setPrevious("");
              setReference("");
              setPrompt(j.prompt);
            }}
          >
            {t("Reuse prompt", "Réutiliser le texte", "إعادة استخدام النص")}
          </button>
          {j.status === "COMPLETED" && (
            <>
              <button
                onClick={() => {
                  setReference("");
                  setPrevious(j.id);
                }}
              >
                {t(
                  "Use as reference",
                  "Utiliser comme référence",
                  "استخدم كمرجع",
                )}
              </button>
              <button
                onClick={async () => {
                  try {
                    setImage(
                      (
                        await api<{ src: string }>(
                          "generations/" + j.id + "/image",
                        )
                      ).src,
                    );
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                }}
              >
                {t("Preview", "Aperçu", "معاينة")}
              </button>
            </>
          )}
        </article>
      ))}
    </details>
  );
}
