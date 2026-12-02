"use client";
import { isCeremonyService, isAnteRoomService, anteRoomService } from "@/lib/contracts/service-specs.mjs";
const input =
  "w-full rounded-xl border border-slate-300 bg-white p-2 text-base text-slate-900";
export default function ServiceSpecsEditor({ value = [], onChange }) {
  const update = (i, key, v) =>
    onChange(value.map((s, n) => (n === i ? { ...s, [key]: v } : s)));
  return (
    <section className="space-y-3">
      <h3 className="font-bold">Serviços contratados</h3>
      {value.map((s, i) => (
        <fieldset
          key={s.id}
          className="grid gap-3 rounded-2xl border border-slate-200 p-4 md:grid-cols-2"
        >
          <legend className="px-2 font-semibold">
            {s.label || `Serviço ${i + 1}`}
          </legend>
          <label>
            Tipo do serviço
            <input
              className={input}
              value={s.label}
              onChange={(e) => update(i, "label", e.target.value)}
            />
          </label>
          <label>
            Formação
            <input
              className={input}
              value={s.formation}
              onChange={(e) => update(i, "formation", e.target.value)}
              placeholder="Trio, Quarteto..."
            />
          </label>
          <label>
            Instrumentos/funções
            <input
              className={input}
              value={Array.isArray(s.roles) ? s.roles.join(", ") : s.roles}
              onChange={(e) =>
                update(
                  i,
                  "roles",
                  e.target.value.split(",").map((x) => x.trim()),
                )
              }
              placeholder="Voz, Violino, Teclado"
            />
          </label>
          {isCeremonyService(s) ? (
            <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">Cerimônia: pelo tempo que durar, sem duração contratual estipulada.</div>
          ) : <label>
            Duração em minutos
            <input
              className={input}
              type="number"
              min="1"
              max="14400"
              value={s.duration_minutes ?? ""}
              onChange={(e) =>
                update(
                  i,
                  "duration_minutes",
                  e.target.value === "" ? null : Number(e.target.value),
                )
              }
            />
          </label>}
          {isAnteRoomService(s)&&<label>Valor adicional negociado (R$)<input className={input} type="number" min="0" step="0.01" value={s.price_amount??""} onChange={e=>update(i,"price_amount",e.target.value===""?null:Number(e.target.value))}/><span className="block text-xs text-slate-500">Inclua no valor acertado; zero se já estiver incluído.</span></label>}
          <label className="md:col-span-2">
            Observações específicas
            <textarea
              className={input}
              value={s.notes || ""}
              onChange={(e) => update(i, "notes", e.target.value)}
            />
          </label>
          <button
            type="button"
            className="text-left text-sm text-red-700"
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          >
            Remover serviço
          </button>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-3">
        {[
          ["primary", "Cerimônia"],
          ["antesala", "Antessala — recepção musical dos convidados"],
          ["reception", "Receptivo"],
          ["other", "Outro serviço"],
        ].filter(([kind])=>kind!=="antesala"||!anteRoomService(value)).map(([kind, label]) => (
          <button
            className="rounded-xl border border-violet-300 bg-white px-3 py-2 text-violet-800"
            type="button"
            key={kind}
            onClick={() =>
              onChange([
                ...value,
                {
                  id: crypto.randomUUID(),
                  kind,
                  label: kind === "other" ? "Novo serviço" : label,
                  formation: kind==="antesala"?(value.find(s=>s.kind==="primary")?.formation||""):"",
                  roles: kind==="antesala"?(value.find(s=>s.kind==="primary")?.roles||[]):[],
                  duration_minutes: kind==="antesala"?30:null,
                  ...(kind==="antesala"?{price_amount:null}:{}),
                  notes: "",
                },
              ])
            }
          >
            Adicionar {label.toLowerCase()}
          </button>
        ))}
      </div>
    </section>
  );
}
