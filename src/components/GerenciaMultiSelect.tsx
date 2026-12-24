"use client";

import { useState, useEffect, useRef } from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { GERENCIAS_BASE, extraerGerencias } from "@/lib/auditoria";

interface GerenciaMultiSelectProps {
  value: string;
  onChange: (value: string) => void;
  name?: string;
  required?: boolean;
}

export default function GerenciaMultiSelect({
  value,
  onChange,
  name = "gerenciaResponsable",
  required = true,
}: GerenciaMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [opciones, setOpciones] = useState<string[]>(GERENCIAS_BASE);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = value
    ? value
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  // Incorporar dinámicamente las gerencias ya cargadas en SharePoint
  useEffect(() => {
    let active = true;
    fetch("/api/auditorias")
      .then((res) => (res.ok ? res.json() : []))
      .then((items: any[]) => {
        if (!active || !Array.isArray(items)) return;
        const mapa = new Map<string, string>();
        GERENCIAS_BASE.forEach((g) => mapa.set(g.toLowerCase(), g));
        items.forEach((item) => {
          extraerGerencias(item.gerenciaResponsable).forEach((g) => {
            const key = g.toLowerCase();
            if (!mapa.has(key)) mapa.set(key, g);
          });
        });
        setOpciones(Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, "es")));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Cerrar desplegable al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleGerencia = (g: string) => {
    const exists = selected.some((s) => s.toLowerCase() === g.toLowerCase());
    const next = exists
      ? selected.filter((s) => s.toLowerCase() !== g.toLowerCase())
      : [...selected, g];
    onChange(next.join(" / "));
  };

  const removeGerencia = (g: string) => {
    const next = selected.filter((s) => s !== g);
    onChange(next.join(" / "));
  };

  const addCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    if (!opciones.some((o) => o.toLowerCase() === trimmed.toLowerCase())) {
      setOpciones((prev) => [...prev, trimmed].sort((a, b) => a.localeCompare(b, "es")));
    }
    if (!selected.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      onChange([...selected, trimmed].join(" / "));
    }
    setCustomInput("");
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Input oculto para mantener compatibilidad con FormData y validación */}
      <input type="hidden" name={name} value={value} />

      <div
        onClick={() => setOpen((o) => !o)}
        className={`min-h-[42px] w-full bg-slate-50 border rounded-lg px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 cursor-pointer transition-all hover:bg-white ${
          open ? "border-[#0098B3] ring-2 ring-[#0098B3]/30 bg-white" : "border-slate-200"
        }`}
      >
        {selected.length === 0 ? (
          <span className="text-sm text-slate-400 px-1 py-0.5 flex-1">
            Seleccioná una o más gerencias...
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5 flex-1">
            {selected.map((g) => (
              <span
                key={g}
                className="inline-flex items-center gap-1 bg-[#e6f7fa] text-[#002B49] border border-[#0098B3]/30 px-2 py-0.5 rounded-md text-xs font-semibold"
              >
                {g}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeGerencia(g);
                  }}
                  className="text-[#0098B3] hover:text-rose-600 transition-colors"
                  aria-label={`Quitar ${g}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <ChevronDown
          size={16}
          className={`text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </div>

      {required && selected.length === 0 && (
        <p className="text-[11px] text-slate-400 mt-1">
          Podés elegir varias gerencias de la lista o agregar una nueva.
        </p>
      )}

      {open && (
        <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="max-h-56 overflow-y-auto p-1.5 divide-y divide-slate-50">
            {opciones.map((g) => {
              const isChecked = selected.some((s) => s.toLowerCase() === g.toLowerCase());
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleGerencia(g)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between gap-2 transition-colors ${
                    isChecked
                      ? "bg-[#e6f7fa]/70 text-[#002B49] font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{g}</span>
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      isChecked
                        ? "bg-[#0098B3] border-[#0098B3] text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {isChecked && <Check size={12} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-2 bg-slate-50 border-t border-slate-200 flex gap-1.5">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
              placeholder="Agregar otra gerencia a mano..."
              className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-[#0098B3]/30 focus:border-[#0098B3] outline-none"
            />
            <button
              type="button"
              onClick={addCustom}
              className="bg-[#0098B3] hover:bg-[#00839a] text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors shrink-0"
            >
              <Plus size={13} />
              Agregar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
