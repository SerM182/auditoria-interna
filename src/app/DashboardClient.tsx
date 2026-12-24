"use client"

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Plus,
  Calendar,
  Edit2,
  FileText,
  CheckCircle,
  AlertCircle,
  Clock,
  Trash2,
  Download,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  X,
  AlarmClock,
  CalendarClock,
  Minus,
  ChevronDown,
  ChevronRight,
  User,
} from 'lucide-react';
import {
  DIAS_AVISO_VENCIMIENTO,
  VISTAS,
  coincideGerencia,
  coincideInforme,
  coincideVista,
  diasRestantes,
  extraerGerencias,
  situacionPlazo,
  type SituacionPlazo,
  type Vista,
} from "@/lib/auditoria";

type Registro = {
  id: number;
  codigoProyecto: string;
  fecha: string | Date;
  nHallazgos: string | number;
  gerenciaResponsable: string;
  descripcionHallazgo?: string;
  descripcionAccionCorrectiva?: string;
  seguimientosAcciones?: string;
  observaciones?: string;
  responsable: string;
  estadoObservacion: string;
  fechaImplementacionCorreccion: string | Date | null;
  createdAt: string | Date;
};

type SortKey = 'codigoProyecto' | 'nHallazgos' | 'fecha' | 'gerenciaResponsable' | 'estadoObservacion' | 'plazo';
type SortDir = 'asc' | 'desc';

const SORT_LABELS: Record<SortKey, string> = {
  codigoProyecto: 'Código',
  nHallazgos: 'N°',
  fecha: 'Fecha',
  gerenciaResponsable: 'Gerencia',
  estadoObservacion: 'Estado',
  plazo: 'Plazo',
};

/** Orden de urgencia para ordenar por plazo: primero lo que ya venció. */
const PRIORIDAD_PLAZO: Record<SituacionPlazo, number> = {
  vencido: 0,
  'por-vencer': 1,
  'en-plazo': 2,
  'sin-plazo': 3,
  cerrado: 4,
};

export default function DashboardClient({ registros, session }: { registros: Registro[], session?: any }) {
  const router = useRouter();
  const isReadOnly = session?.role === 'coordinador';

  // Filtros en cascada: 1° Gerencia -> 2° Informe -> 3° Estado
  const [gerenciaFiltro, setGerenciaFiltro] = useState("");
  const [informeFiltro, setInformeFiltro] = useState("");
  const [vista, setVista] = useState<Vista>("Todos");

  const [sortKey, setSortKey] = useState<SortKey>('fecha');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Registro | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Lista única de gerencias limpias disponibles en los registros visibles
  const gerenciasDisponibles = useMemo(() => {
    const mapa = new Map<string, string>();
    registros.forEach((r) => {
      extraerGerencias(r.gerenciaResponsable).forEach((g) => {
        const key = g.toLowerCase();
        if (!mapa.has(key)) mapa.set(key, g);
      });
    });
    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }, [registros]);

  // Lista de informes habilitada al elegir una gerencia
  const informesDisponibles = useMemo(() => {
    if (!gerenciaFiltro) return [];
    const set = new Set<string>();
    registros.forEach((r) => {
      if (coincideGerencia(r, gerenciaFiltro) && r.codigoProyecto) {
        set.add(String(r.codigoProyecto).trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }, [registros, gerenciaFiltro]);

  // Registros filtrados por Gerencia + Informe (base para KPIs)
  const baseRegistros = useMemo(() => {
    return registros.filter(
      (reg) => coincideGerencia(reg, gerenciaFiltro) && coincideInforme(reg, informeFiltro),
    );
  }, [registros, gerenciaFiltro, informeFiltro]);

  // Registros finales mostrados en tabla (Gerencia + Informe + Estado + Orden)
  const filteredRegistros = useMemo(() => {
    const filtered = baseRegistros.filter((reg) => coincideVista(reg, vista));

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'nHallazgos') {
        cmp = String(a.nHallazgos).localeCompare(String(b.nHallazgos), 'es', { numeric: true });
      } else if (sortKey === 'fecha') {
        cmp = new Date(a.fecha).getTime() - new Date(b.fecha).getTime();
      } else if (sortKey === 'plazo') {
        const pa = PRIORIDAD_PLAZO[situacionPlazo(a.estadoObservacion, a.fechaImplementacionCorreccion)];
        const pb = PRIORIDAD_PLAZO[situacionPlazo(b.estadoObservacion, b.fechaImplementacionCorreccion)];
        cmp =
          pa - pb ||
          (diasRestantes(a.fechaImplementacionCorreccion) ?? Infinity) -
            (diasRestantes(b.fechaImplementacionCorreccion) ?? Infinity);
      } else {
        cmp = String(a[sortKey]).localeCompare(String(b[sortKey]), 'es');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [baseRegistros, vista, sortKey, sortDir]);

  const total = baseRegistros.length;
  const pendientes = baseRegistros.filter(r => r.estadoObservacion === 'Pendiente').length;
  const enProceso = baseRegistros.filter(r => r.estadoObservacion === 'En Proceso').length;
  const cerrados = baseRegistros.filter(r => r.estadoObservacion === 'Cerrado').length;

  const situaciones = useMemo(
    () => baseRegistros.map((r) => situacionPlazo(r.estadoObservacion, r.fechaImplementacionCorreccion)),
    [baseRegistros],
  );
  const vencidos = situaciones.filter((s) => s === 'vencido').length;
  const porVencer = situaciones.filter((s) => s === 'por-vencer').length;

  // La exportación arrastra los filtros activos: se descarga solo lo filtrado.
  const exportHref = useMemo(() => {
    const params = new URLSearchParams();
    if (gerenciaFiltro) params.set('gerencia', gerenciaFiltro);
    if (informeFiltro) params.set('informe', informeFiltro);
    if (vista !== 'Todos') params.set('vista', vista);
    const qs = params.toString();
    return qs ? `/api/auditorias/export?${qs}` : '/api/auditorias/export';
  }, [gerenciaFiltro, informeFiltro, vista]);

  const hayFiltros = gerenciaFiltro !== '' || informeFiltro !== '' || vista !== 'Todos';

  const handleGerenciaChange = (nuevaGerencia: string) => {
    setGerenciaFiltro(nuevaGerencia);
    setInformeFiltro('');
  };

  const limpiarFiltros = () => {
    setGerenciaFiltro('');
    setInformeFiltro('');
    setVista('Todos');
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/auditorias/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setDeleteTarget(null);
        router.refresh();
      } else {
        alert('Error al eliminar el registro.');
      }
    } catch (error) {
      console.error(error);
      alert('Error en el servidor.');
    } finally {
      setDeleting(false);
    }
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown size={12} className="text-slate-300" />;
    return sortDir === 'asc'
      ? <ArrowUp size={12} className="text-[#0098B3]" />
      : <ArrowDown size={12} className="text-[#0098B3]" />;
  };

  const Th = ({ col, children, center }: { col: SortKey; children: React.ReactNode; center?: boolean }) => (
    <th className={`px-3.5 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider ${center ? 'text-center' : 'text-left'}`}>
      <button
        onClick={() => handleSort(col)}
        className={`inline-flex items-center gap-1 hover:text-[#0098B3] transition-colors ${center ? 'justify-center' : ''}`}
      >
        {children}
        <SortIcon col={col} />
      </button>
    </th>
  );

  /** Tarjeta de KPI que además funciona como filtro rápido. */
  const KpiCard = ({
    icon, label, value, filtro, tone,
  }: {
    icon: React.ReactNode;
    label: string;
    value: number;
    filtro: Vista;
    tone: { card: string; iconBox: string; label: string; value: string; ring: string };
  }) => {
    const activo = vista === filtro;
    return (
      <button
        type="button"
        onClick={() => setVista(activo ? 'Todos' : filtro)}
        aria-pressed={activo}
        title={activo ? 'Quitar filtro' : `Filtrar por ${label}`}
        className={`${tone.card} rounded-xl border shadow-xs p-4 flex items-center gap-3.5 text-left transition-all hover:shadow-md hover:-translate-y-0.5 ${activo ? `ring-2 ${tone.ring}` : ''}`}
      >
        <div className={`p-2.5 rounded-lg ${tone.iconBox}`}>{icon}</div>
        <div>
          <p className={`text-[11px] font-bold uppercase tracking-wider ${tone.label}`}>{label}</p>
          <p className={`text-2xl font-black ${tone.value}`}>{value}</p>
        </div>
      </button>
    );
  };

  /** Celda de plazo: convierte la fecha de implementación/vencimiento en una señal accionable. */
  const CeldaPlazo = ({ reg }: { reg: Registro }) => {
    const situacion = situacionPlazo(reg.estadoObservacion, reg.fechaImplementacionCorreccion);
    const dias = diasRestantes(reg.fechaImplementacionCorreccion);
    const fechaTexto = reg.fechaImplementacionCorreccion
      ? new Date(reg.fechaImplementacionCorreccion).toLocaleDateString('es-AR', { timeZone: 'UTC' })
      : null;

    if (situacion === 'sin-plazo') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
          <Minus size={12} />
          Sin plazo
        </span>
      );
    }

    if (situacion === 'cerrado') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
          <CheckCircle size={12} className="text-emerald-500" />
          {fechaTexto ?? 'Cerrado'}
        </span>
      );
    }

    if (situacion === 'vencido') {
      const atraso = Math.abs(dias ?? 0);
      return (
        <div className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-md text-[11px] font-bold w-fit">
            <AlarmClock size={12} />
            Vencido ({atraso}d)
          </span>
          <span className="text-[10px] text-slate-400 font-medium">{fechaTexto}</span>
        </div>
      );
    }

    if (situacion === 'por-vencer') {
      return (
        <div className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md text-[11px] font-bold w-fit">
            <CalendarClock size={12} />
            {dias === 0 ? 'Vence hoy' : `En ${dias}d`}
          </span>
          <span className="text-[10px] text-slate-400 font-medium">{fechaTexto}</span>
        </div>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
        <Calendar size={12} className="text-slate-400" />
        {fechaTexto}
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto p-5 md:p-6 bg-[#F8F9FA] min-h-[calc(100vh-64px)]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl md:text-3xl font-bold text-[#002B49]">Panel de Seguimiento</h1>
            <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              En vivo
            </span>
            {isReadOnly && (
              <span className="bg-teal-100 text-teal-700 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-teal-200">
                Solo lectura
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {session?.role === 'admin' && (
            <Link href="/admin/usuarios" className="bg-purple-100 border border-purple-200 hover:bg-purple-200 text-purple-700 px-4 py-2 rounded-lg shadow-sm font-semibold text-sm transition-colors flex items-center gap-2">
              Gestionar Usuarios
            </Link>
          )}
          <a
            href={exportHref}
            className="bg-white border border-slate-200 hover:border-[#0098B3]/50 hover:bg-[#e6f7fa] text-slate-700 hover:text-[#0098B3] px-4 py-2 rounded-lg shadow-sm font-semibold text-sm transition-colors flex items-center gap-2"
            title={hayFiltros ? 'Exporta únicamente los registros filtrados' : 'Exporta todos los registros'}
          >
            <Download size={16} />
            Exportar Excel
            {hayFiltros && (
              <span className="bg-[#0098B3] text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                {filteredRegistros.length}
              </span>
            )}
          </a>
          {!isReadOnly && (
            <Link href="/nuevo" className="bg-[#0098B3] hover:bg-[#00839a] text-white px-4 py-2 rounded-lg shadow-sm font-semibold text-sm transition-colors flex items-center gap-2">
              <Plus size={16} />
              Nuevo Registro
            </Link>
          )}
          <button onClick={async () => {
             const { logoutAction } = await import('@/app/actions');
             logoutAction();
          }} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg shadow-sm font-semibold text-sm transition-colors">
            Salir
          </button>
        </div>
      </div>

      {/* Alerta de vencimientos */}
      {vencidos > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="p-2 bg-white text-rose-600 rounded-lg shadow-sm shrink-0 w-fit">
            <AlarmClock size={20} />
          </div>
          <div className="flex-1">
            <p className="text-sm font-bold text-rose-800">
              {vencidos === 1
                ? 'Hay 1 acción correctiva con el plazo vencido'
                : `Hay ${vencidos} acciones correctivas con el plazo vencido`}
            </p>
            <p className="text-xs text-rose-600/90 font-medium mt-0.5">
              La fecha de vencimiento ya pasó y la observación sigue abierta.
              {porVencer > 0 && ` Otras ${porVencer} vencen en los próximos ${DIAS_AVISO_VENCIMIENTO} días.`}
            </p>
          </div>
          <button
            onClick={() => setVista('Vencidos')}
            className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-colors shrink-0 w-fit"
          >
            Ver vencidas
          </button>
        </div>
      )}

      {/* Tarjetas de Resumen KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5 mb-5">
        <KpiCard
          icon={<FileText size={22} />}
          label="Total Registros"
          value={total}
          filtro="Todos"
          tone={{ card: 'bg-white border-slate-200', iconBox: 'bg-slate-50 text-slate-600 border border-slate-100', label: 'text-slate-500', value: 'text-slate-800', ring: 'ring-slate-300' }}
        />
        <KpiCard
          icon={<AlertCircle size={22} />}
          label="Pendientes"
          value={pendientes}
          filtro="Pendiente"
          tone={{ card: 'bg-rose-50 border-rose-100', iconBox: 'bg-white text-rose-600 shadow-sm', label: 'text-rose-600/80', value: 'text-rose-600', ring: 'ring-rose-300' }}
        />
        <KpiCard
          icon={<Clock size={22} />}
          label="En Proceso"
          value={enProceso}
          filtro="En Proceso"
          tone={{ card: 'bg-amber-50 border-amber-100', iconBox: 'bg-white text-amber-600 shadow-sm', label: 'text-amber-600/80', value: 'text-amber-600', ring: 'ring-amber-300' }}
        />
        <KpiCard
          icon={<CheckCircle size={22} />}
          label="Cerrados"
          value={cerrados}
          filtro="Cerrado"
          tone={{ card: 'bg-emerald-50 border-emerald-100', iconBox: 'bg-white text-emerald-600 shadow-sm', label: 'text-emerald-600/80', value: 'text-emerald-600', ring: 'ring-emerald-300' }}
        />
        <KpiCard
          icon={<AlarmClock size={22} />}
          label="Plazo Vencido"
          value={vencidos}
          filtro="Vencidos"
          tone={{
            card: vencidos > 0 ? 'bg-[#002B49] border-[#002B49]' : 'bg-white border-slate-200',
            iconBox: vencidos > 0 ? 'bg-white/10 text-rose-300' : 'bg-slate-50 text-slate-400 border border-slate-100',
            label: vencidos > 0 ? 'text-white/70' : 'text-slate-500',
            value: vencidos > 0 ? 'text-rose-300' : 'text-slate-800',
            ring: 'ring-[#0098B3]',
          }}
        />
      </div>

      {/* Filtros en cascada: 1° Gerencia -> 2° Informe -> 3° Estados */}
      <div className="bg-white p-3.5 rounded-xl shadow-xs border border-slate-200 mb-5 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
        <div className="flex-1">
          <select
            value={gerenciaFiltro}
            onChange={(e) => handleGerenciaChange(e.target.value)}
            aria-label="Filtrar por Gerencia"
            className="w-full border-slate-200 border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-[#0098B3]/30 focus:border-[#0098B3] outline-none transition-all text-sm bg-slate-50 hover:bg-white cursor-pointer font-medium text-slate-700"
          >
            <option value="">Todas las Gerencias</option>
            {gerenciasDisponibles.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        <ArrowRight size={16} className="hidden lg:block text-slate-300 shrink-0" />

        <div className="flex-1">
          <select
            value={informeFiltro}
            onChange={(e) => setInformeFiltro(e.target.value)}
            disabled={!gerenciaFiltro}
            aria-label="Filtrar por Informe"
            className="w-full border-slate-200 border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-[#0098B3]/30 focus:border-[#0098B3] outline-none transition-all text-sm bg-slate-50 hover:bg-white cursor-pointer font-medium text-slate-700 disabled:opacity-55 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {gerenciaFiltro ? 'Todos los informes de esta gerencia' : 'Informe (al elegir Gerencia)'}
            </option>
            {informesDisponibles.map((inf) => (
              <option key={inf} value={inf}>{inf}</option>
            ))}
          </select>
        </div>

        <ArrowRight size={16} className="hidden lg:block text-slate-300 shrink-0" />

        <div className="w-full lg:w-60">
          <select
            value={vista}
            onChange={(e) => setVista(e.target.value as Vista)}
            aria-label="Filtrar por Estado"
            className="w-full border-slate-200 border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-[#0098B3]/30 focus:border-[#0098B3] outline-none transition-all text-sm bg-slate-50 hover:bg-white cursor-pointer font-medium text-slate-700"
          >
            <option value="Todos">Todos los Estados</option>
            <optgroup label="Estado de la observación">
              {VISTAS.filter((v) => v.grupo === 'Estado').map((v) => (
                <option key={v.value} value={v.value}>{v.label}</option>
              ))}
            </optgroup>
            <optgroup label="Vencimiento del plazo">
              {VISTAS.filter((v) => v.grupo === 'Vencimiento').map((v) => (
                <option key={v.value} value={v.value}>{v.label}</option>
              ))}
            </optgroup>
          </select>
        </div>

        {hayFiltros && (
          <button
            onClick={limpiarFiltros}
            className="w-full lg:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-[#0098B3] border border-slate-200 hover:border-[#0098B3]/50 rounded-lg px-3 py-2.5 transition-colors"
          >
            <X size={14} />
            Limpiar
          </button>
        )}
      </div>

      {/* Tabla compacta (entra en 1 pantalla) con filas expandibles al hacer clic */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-slate-100">
            <thead>
              <tr className="bg-slate-50/75">
                <Th col="codigoProyecto">Código de Proyecto</Th>
                <Th col="nHallazgos" center>N°</Th>
                <Th col="fecha">Fecha</Th>
                <Th col="gerenciaResponsable">Gerencia Responsable</Th>
                <Th col="plazo">Plazo</Th>
                <Th col="estadoObservacion">Estado</Th>
                <th className="px-3.5 py-3 text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider">Acciones</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {filteredRegistros.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-slate-500">
                    <Search className="mx-auto h-10 w-10 text-slate-300 mb-3" />
                    <p className="text-lg font-medium text-slate-700">No hay registros</p>
                    <p className="text-sm mt-1">
                      {isReadOnly
                        ? 'Prueba ajustando los filtros.'
                        : 'Prueba ajustando los filtros o crea un nuevo registro.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRegistros.map((reg) => {
                  const vencido =
                    situacionPlazo(reg.estadoObservacion, reg.fechaImplementacionCorreccion) === 'vencido';
                  const isExpanded = expandedId === reg.id;

                  return (
                    <React.Fragment key={reg.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : reg.id)}
                        title="Clic para ver el resumen del hallazgo"
                        className={`cursor-pointer transition-colors group ${
                          isExpanded
                            ? 'bg-[#e6f7fa]/50'
                            : vencido
                              ? 'bg-rose-50/40 hover:bg-rose-50/70'
                              : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className={`px-3.5 py-3.5 max-w-[270px] ${vencido ? 'border-l-2 border-l-rose-400' : ''}`}>
                          <div className="flex items-start gap-2">
                            <span className="mt-1 text-slate-400 shrink-0">
                              {isExpanded ? <ChevronDown size={14} className="text-[#0098B3]" /> : <ChevronRight size={14} />}
                            </span>
                            <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              reg.estadoObservacion === 'Cerrado' ? 'bg-emerald-500' :
                              reg.estadoObservacion === 'En Proceso' ? 'bg-amber-500' : 'bg-rose-500'
                            }`}></span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-800 leading-snug break-words">{reg.codigoProyecto}</p>
                              <p className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">ID: {reg.id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap text-center">
                          <span className="inline-flex items-center justify-center bg-[#e6f7fa] text-[#0098B3] px-2.5 py-1 rounded-md text-xs font-bold border border-[#0098B3]/20">
                            {reg.nHallazgos}
                          </span>
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                            <Calendar size={13} className="text-slate-400 shrink-0" />
                            {new Date(reg.fecha).toLocaleDateString('es-AR', { timeZone: 'UTC' })}
                          </div>
                        </td>
                        <td className="px-3.5 py-3.5 max-w-[230px] text-xs text-slate-600 font-medium leading-snug break-words">
                          {reg.gerenciaResponsable}
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <CeldaPlazo reg={reg} />
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <span className={`px-2.5 py-1 inline-flex text-xs font-semibold rounded-full border
                            ${reg.estadoObservacion === 'Cerrado' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                              reg.estadoObservacion === 'En Proceso' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-rose-50 text-rose-600 border-rose-200'}`}>
                            {reg.estadoObservacion}
                          </span>
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            <Link
                              href={`/ver/${reg.id}`}
                              title="Ver ficha completa"
                              aria-label="Ver ficha completa"
                              className="inline-flex items-center justify-center w-8 h-8 border border-[#0098B3]/30 bg-[#e6f7fa] text-[#0098B3] hover:bg-[#0098B3]/20 rounded-lg transition-colors"
                            >
                              <FileText size={14} />
                            </Link>
                            {!isReadOnly && (
                              <>
                                <Link
                                  href={`/editar/${reg.id}`}
                                  title="Modificar registro"
                                  aria-label="Modificar registro"
                                  className="inline-flex items-center justify-center w-8 h-8 border border-amber-300 bg-amber-50/70 text-amber-700 hover:bg-amber-100 rounded-lg transition-colors"
                                >
                                  <Edit2 size={14} />
                                </Link>
                                <button
                                  onClick={() => setDeleteTarget(reg)}
                                  title="Eliminar registro"
                                  aria-label="Eliminar registro"
                                  className="inline-flex items-center justify-center w-8 h-8 border border-rose-300 bg-rose-50/70 text-rose-600 hover:bg-rose-100 rounded-lg transition-colors"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/90 border-b border-slate-200">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                              <div className="bg-white rounded-xl border border-slate-200 p-4">
                                <p className="text-[11px] font-bold text-[#0098B3] uppercase tracking-wider mb-1.5">
                                  Descripción del Hallazgo
                                </p>
                                <p className="text-slate-700 whitespace-pre-wrap leading-relaxed text-xs">
                                  {reg.descripcionHallazgo || 'Sin descripción cargada.'}
                                </p>
                              </div>
                              <div className="bg-white rounded-xl border border-slate-200 p-4">
                                <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider mb-1.5">
                                  Acción Correctiva
                                </p>
                                <p className="text-slate-700 whitespace-pre-wrap leading-relaxed text-xs">
                                  {reg.descripcionAccionCorrectiva || 'Sin acción correctiva cargada.'}
                                </p>
                              </div>
                              {(reg.seguimientosAcciones || reg.observaciones) && (
                                <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {reg.seguimientosAcciones && (
                                    <div>
                                      <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider mb-1">
                                        Seguimiento
                                      </p>
                                      <p className="text-slate-700 whitespace-pre-wrap text-xs leading-relaxed">
                                        {reg.seguimientosAcciones}
                                      </p>
                                    </div>
                                  )}
                                  {reg.observaciones && (
                                    <div>
                                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                                        Observaciones
                                      </p>
                                      <p className="text-slate-700 whitespace-pre-wrap text-xs leading-relaxed">
                                        {reg.observaciones}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <User size={13} className="text-slate-400" />
                                Auditor / Responsable: <strong className="text-slate-700">{reg.responsable}</strong>
                              </span>
                              <Link
                                href={`/ver/${reg.id}`}
                                className="font-bold text-[#0098B3] hover:underline"
                              >
                                Abrir ficha completa →
                              </Link>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 flex justify-between items-center text-xs text-slate-500 font-medium">
          <span>Mostrando {filteredRegistros.length} de {registros.length} registros</span>
          <span className="text-slate-400">
            Clic en cualquier fila para leer el hallazgo • Ordenado por {SORT_LABELS[sortKey]} ({sortDir === 'asc' ? '↑' : '↓'})
          </span>
        </div>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border-t-4 border-t-rose-500">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-lg">
                  <Trash2 size={22} />
                </div>
                <h3 className="text-lg font-bold text-slate-800">Eliminar registro</h3>
              </div>
              <button
                onClick={() => setDeleteTarget(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <p className="text-slate-600 text-sm mb-1">
              ¿Estás seguro de que querés eliminar el registro del proyecto
            </p>
            <p className="text-slate-800 font-bold mb-4">
              {deleteTarget.codigoProyecto} <span className="text-slate-400 font-normal">(ID: {deleteTarget.id})</span>?
            </p>
            <p className="text-rose-600 text-xs font-semibold bg-rose-50 border border-rose-100 rounded-lg p-3 mb-6">
              ⚠️ Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-5 py-2.5 border border-slate-300 text-slate-700 rounded-lg font-medium hover:bg-slate-50 transition-colors text-sm disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 rounded-lg font-semibold shadow-sm flex items-center gap-2 text-sm transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {deleting ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    Eliminando...
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    Sí, eliminar
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
