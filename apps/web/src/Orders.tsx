import { MediaLinks, zoneLabel } from "./Designs";
import React, { useState } from "react";
import { api, date, t, type FileInfo, type Me, type Order } from "./client";
import { margin } from "../../../packages/shared/domain.ts";

const labels: Record<string, string> = {
  PENDING: t("Pending", "En attente", "قيد الانتظار"),
  CONFIRMED: t("Confirmed", "Confirmée", "تم التأكيد"),
  ASSIGNED: t("Assigned", "Affectée", "تم الإسناد"),
  ACCEPTED: t("Accepted", "Acceptée", "تم القبول"),
  CUTTING: t("Cutting", "Coupe", "القص"),
  SEWING: t("Sewing", "Couture", "الخياطة"),
  PRINTING: t("Printing", "Impression", "الطباعة"),
  QUALITY_CONTROL: t("Quality control", "Contrôle qualité", "مراقبة الجودة"),
  READY_FOR_PICKUP: t("Ready for pickup", "Prête à retirer", "جاهز للاستلام"),
  SHIPPED: t("Shipped", "Expédiée", "تم الشحن"),
  DELIVERED: t("Delivered", "Livrée", "تم التسليم"),
  RETURNED: t("Returned", "Retournée", "تم الإرجاع"),
  REWORK: t("Rework", "Retouche", "إعادة العمل"),
  REJECTED: t("Rejected", "Refusée", "مرفوض"),
  ISSUE: t("Issue", "Incident", "مشكلة"),
  CANCELLED: t("Cancelled", "Annulée", "ملغى"),
};
const verbs: Record<string, string> = {
  CONFIRMED: t("Confirm order", "Confirmer", "تأكيد الطلب"),
  ASSIGNED: t("Assign atelier", "Affecter", "إسناد الورشة"),
  ACCEPTED: t("Accept job", "Accepter", "قبول العمل"),
  REJECTED: t("Reject job", "Refuser", "رفض العمل"),
  ISSUE: t("Report issue", "Signaler un incident", "الإبلاغ عن مشكلة"),
  CANCELLED: t("Cancel order", "Annuler", "إلغاء الطلب"),
  RETURNED: t("Record return", "Enregistrer le retour", "تسجيل الإرجاع"),
};
const side = zoneLabel;
export function Files({ files }: { files: FileInfo[] }) {
  const [error, setError] = useState("");
  async function download(id: string) {
    try {
      setError("");
      const { url } = await api<{ url: string }>("files/" + id);
      const link = document.createElement("a");
      link.href = url;
      link.rel = "noreferrer";
      link.click();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      {files.map(({ id, side: s, spec }) => (
        <div className="file" key={id}>
          <button onClick={() => download(id)}>↓ {side(s)} PNG</button>
          <span dir="ltr">
            {spec.widthCm} × {spec.heightCm} cm · {spec.dpi} DPI
          </span>
          {spec.lowResolution && (
            <strong>
              {t("Low resolution", "Résolution faible", "دقة منخفضة")}
            </strong>
          )}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function sheet(order: Order) {
  const job = order.job!;
  const rows = [
    "LEBSA   /   " + order.id,
    date(job.deadline),
    job.fabric + " · " + job.method,
    "",
    t(
      "Measurements in cm from the top left of the print area.",
      "Mesures en cm depuis le coin supérieur gauche de la zone imprimable.",
      "القياسات بالسنتيمتر من أعلى يسار منطقة الطباعة.",
    ),
  ];
  for (const item of order.items) {
    rows.push("", item.qty + " × " + item.description);
    for (const { side: s, spec, id } of item.files) {
      rows.push(
        side(s) + " · " + id,
        spec.widthCm +
          " × " +
          spec.heightCm +
          " cm · " +
          spec.dpi +
          " DPI" +
          (spec.lowResolution ? " ⚠ < 300 DPI" : ""),
        "#    X    Y    W    H    °",
      );
      spec.placements.forEach((p, i) =>
        rows.push(
          [i + 1, p.centerX, p.centerY, p.width, p.height, p.rotation].join(
            "    ",
          ),
        ),
      );
    }
  }
  const link = document.createElement("a");
  link.download = "LEBSA-" + order.id + ".txt";
  link.href = URL.createObjectURL(
    new Blob([rows.join("\r\n")], { type: "text/plain;charset=utf-8" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

type Run = (work: () => Promise<unknown>) => void;
export function Ateliers({ me, run }: { me: Me; run: Run }) {
  return (
    <details className="box">
      <summary>
        {t("Ateliers", "Ateliers", "الورشات")} · {me.ateliers.length}
      </summary>
      {me.ateliers.map((a) => (
        <p key={a.id}>
          {a.name} · {a.fee} TND × {a.capacity}
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          run(() =>
            api("ateliers", {
              ...data,
              capacity: Number(data.capacity),
              fee: Number(data.fee),
            }),
          );
        }}
      >
        <label>
          {t("Atelier name", "Nom de l’atelier", "اسم الورشة")}
          <input required name="name" minLength={2} maxLength={80} />
        </label>
        <label>
          {t("Member account ID", "Identifiant du membre", "معرّف حساب العضو")}
          <input required name="memberId" />
        </label>
        <label>
          {t("Concurrent orders", "Commandes simultanées", "الطلبات المتزامنة")}
          <input required type="number" min="1" max="10000" name="capacity" />
        </label>
        <label>
          {t("Fee per garment", "Tarif par pièce", "أجرة القطعة")} · TND
          <input
            required
            type="number"
            min="0.001"
            step="0.001"
            max="100000"
            name="fee"
          />
        </label>
        <button className="dark">
          {t("Create atelier", "Créer un atelier", "إضافة ورشة")}
        </button>
      </form>
    </details>
  );
}

export function Orders({
  orders,
  me,
  run,
}: {
  orders: Order[];
  me: Me;
  run: Run;
}) {
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const statuses = [...new Set(orders.map((o) => o.status))];
  const current = statuses.includes(filter) ? filter : "";
  const staff = !["customer", "creator"].includes(me.role);
  return (
    <section className="stack">
      {me.role === "atelier" && (
        <p>
          {t(
            "Earned on delivered orders",
            "Gains sur les commandes livrées",
            "أرباح الطلبات المسلّمة",
          )}{" "}
          ·{" "}
          {orders.reduce(
            (n, o) =>
              n +
              (o.status === "DELIVERED"
                ? Math.round((o.job?.fee ?? 0) * 1000)
                : 0),
            0,
          ) / 1000}{" "}
          TND
        </p>
      )}
      <div className="pair">
        <h2>
          {t("Orders", "Commandes", "الطلبات")} · {orders.length}
        </h2>
        {orders.length > 0 && (
          <select
            aria-label={t("Status", "Statut", "الحالة")}
            value={current}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">{t("All", "Toutes", "الكل")}</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </select>
        )}
      </div>
      {!orders.length && (
        <p>{t("No orders yet.", "Aucune commande.", "لا توجد طلبات بعد.")}</p>
      )}
      {orders
        .filter((o) => !current || current === o.status)
        .map((o) => {
          const { job, address } = o;
          const assign = o.actions.includes("ASSIGNED");
          const revoked = ["CANCELLED", "REJECTED"].includes(o.status);
          return (
            <article key={o.id + "-" + o.status} className="box">
              <div className="pair">
                <b>
                  #{o.id.slice(0, 8)} · {date(o.createdAt)}
                </b>
                <span className="badge">{labels[o.status]}</span>
              </div>
              {o.cancellationRequestedAt && !revoked ? (
                <p>
                  {t(
                    "Cancellation requested",
                    "Annulation demandée",
                    "تم طلب الإلغاء",
                  )}
                </p>
              ) : (
                !staff &&
                ["PENDING", "CONFIRMED", "ASSIGNED"].includes(o.status) && (
                  <button
                    className="link"
                    onClick={() =>
                      run(() => api("orders/" + o.id + "/cancellation", {}))
                    }
                  >
                    {t(
                      "Request cancellation",
                      "Demander l’annulation",
                      "طلب الإلغاء",
                    )}
                  </button>
                )
              )}
              {o.items.map((i, k) => (
                <div key={k} className="item">
                  <b>
                    {i.qty} × {i.description}
                  </b>
                  {(!revoked || me.role !== "atelier") && (
                    <>
                      <MediaLinks media={i} />
                      <Files files={i.files} />
                    </>
                  )}
                </div>
              ))}
              {address && (
                <p>
                  {address.name} · <bdi>{address.phone}</bdi>
                  <br />
                  {address.street}, {address.city} {address.region}
                </p>
              )}
              {o.total != null && (
                <p>
                  <b>
                    {t(
                      "Cash on delivery",
                      "Paiement à la livraison",
                      "الدفع عند الاستلام",
                    )}{" "}
                    · {o.total} TND
                  </b>
                </p>
              )}
              {job && (
                <>
                  <p>
                    {me.ateliers.find((a) => a.id === job.atelierId)?.name}{" "}
                    {job.fabric} · {job.method} · {date(job.deadline)}
                  </p>
                  <p>
                    {t("Fee", "Tarif", "الأجرة")} · {job.fee} TND{" "}
                    {o.total != null && o.deliveryFee != null && (
                      <>
                        {" "}
                        / {t("Margin", "Marge", "الهامش")} ·{" "}
                        {margin(o.total, job.fee, o.deliveryFee)} TND
                      </>
                    )}
                  </p>
                  {job.photos.map((p, i) => (
                    <button
                      className="link"
                      key={p.id}
                      onClick={() =>
                        run(async () => {
                          const link = document.createElement("a");
                          link.href = (
                            await api<{ url: string }>("photos/" + p.id)
                          ).url;
                          link.rel = "noreferrer";
                          link.click();
                        })
                      }
                    >
                      ↓ QC {i + 1}
                    </button>
                  ))}
                  {me.role === "atelier" &&
                    ["QUALITY_CONTROL", "ISSUE", "REWORK"].includes(
                      o.status,
                    ) && (
                      <label>
                        {t("Quality photo", "Photo de contrôle", "صورة الجودة")}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 12 * 1024 * 1024) {
                              window.storefront.toast("12 MiB max");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () =>
                              run(() =>
                                api("jobs/" + job.id + "/photos", {
                                  image: reader.result,
                                }),
                              );
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    )}
                  {!revoked && (
                    <button className="outline" onClick={() => sheet(o)}>
                      ↓{" "}
                      {t(
                        "Manufacturing sheet",
                        "Fiche de fabrication",
                        "بطاقة التصنيع",
                      )}
                    </button>
                  )}
                </>
              )}
              <details open={!staff}>
                <summary>{t("Tracking", "Suivi", "التتبّع")}</summary>
                <ol>
                  {o.events.map((e, i) => (
                    <li key={i}>
                      <b>{labels[e.status]}</b> · {date(e.at)} {e.note}
                    </li>
                  ))}
                </ol>
              </details>
              {!!o.actions.length && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const status = (
                      e.nativeEvent as SubmitEvent
                    ).submitter!.getAttribute("value")!;
                    const values = Object.fromEntries(
                      new FormData(e.currentTarget),
                    );
                    if (
                      ["CANCELLED", "RETURNED", "REJECTED"].includes(status) &&
                      !confirm(verbs[status] + " ?")
                    )
                      return;
                    setError("");
                    if (
                      status === "ASSIGNED" &&
                      (!values.atelierId ||
                        !values.deadline ||
                        !values.fabric ||
                        !values.method)
                    ) {
                      setError(o.id);
                      return;
                    }
                    const fields =
                      status === "ASSIGNED"
                        ? {
                            ...values,
                            deadline: new Date(
                              String(values.deadline),
                            ).toISOString(),
                          }
                        : { note: values.note };
                    run(() => api("orders/" + o.id, { status, ...fields }));
                  }}
                >
                  {assign && (
                    <>
                      <label>
                        {t("Atelier", "Atelier", "الورشة")}
                        <select name="atelierId">
                          <option value="">—</option>
                          {me.ateliers.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} · {a.fee} TND
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t("Deadline", "Échéance", "الموعد النهائي")}
                        <input name="deadline" type="datetime-local" />
                      </label>
                      <label>
                        {t("Fabric", "Tissu", "القماش")}
                        <input name="fabric" maxLength={100} />
                      </label>
                      <label>
                        {t(
                          "Print method",
                          "Technique d’impression",
                          "طريقة الطباعة",
                        )}
                        <input name="method" maxLength={100} />
                      </label>
                      {error === o.id && (
                        <p role="alert">
                          {t(
                            "Complete the assignment fields.",
                            "Complétez les champs.",
                            "أكمل بيانات الإسناد.",
                          )}
                        </p>
                      )}
                    </>
                  )}
                  <label>
                    {t(
                      "Note to admin",
                      "Note à l’administration",
                      "ملاحظة للإدارة",
                    )}
                    <input name="note" maxLength={500} />
                  </label>
                  <div className="pair">
                    {o.actions.map((s, i) => (
                      <button
                        key={s}
                        value={s}
                        className={i ? "outline" : "dark"}
                      >
                        {verbs[s] ?? "→ " + labels[s]}
                      </button>
                    ))}
                  </div>
                </form>
              )}
            </article>
          );
        })}
    </section>
  );
}
