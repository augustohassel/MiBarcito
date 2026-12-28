import React, { useMemo, useState } from 'react';
import { useCategoriasOpcional } from '../context/InventoryContext';
import {
  Bebida,
  CategoriaBebida,
  CATEGORIAS_BEBIDA,
  estaEnAlertaStockBajo,
} from '../domain/models/bebida';
import { CATEGORIAS_PREDETERMINADAS } from '../domain/models/categoria';

export type CriterioOrden =
  | 'nombre_asc'
  | 'nombre_desc'
  | 'volumen_asc'
  | 'volumen_desc'
  | 'precio_asc'
  | 'precio_desc'
  | 'rating_desc'
  | 'rating_asc'
  | 'fecha_desc'
  | 'fecha_asc';

export type FiltroEstadoBotella = 'activas' | 'archivadas' | 'todas';

export interface FiltrosEstado {
  busqueda: string;
  categoria: CategoriaBebida | 'todas';
  subcategoria?: string;
  soloFavoritos: boolean;
  soloStockBajo?: boolean;
  estadoBotella?: FiltroEstadoBotella;
  orden: CriterioOrden;
}

export interface InventarioFiltrosProps {
  filtros: FiltrosEstado;
  onChange: (nuevosFiltros: FiltrosEstado) => void;
  totalResultados: number;
  totalBebidas: number;
}

/**
 * Función pura que filtra y ordena una lista de bebidas en memoria.
 * Garantiza respuesta fluida y reactiva sin llamadas de red ni recargas.
 */
export function filtrarYOrdenarBebidas(
  bebidas: Bebida[],
  filtros: FiltrosEstado
): Bebida[] {
  const query = filtros.busqueda.trim().toLowerCase();

  const filtradas = bebidas.filter((b) => {
    // Filtro por texto (nombre, marca o subcategoría)
    if (query) {
      const coincideNombre = b.nombre.toLowerCase().includes(query);
      const coincideMarca = b.marca.toLowerCase().includes(query);
      const coincideSubcat = b.subcategoria?.toLowerCase().includes(query) ?? false;
      if (!coincideNombre && !coincideMarca && !coincideSubcat) return false;
    }

    // Filtro por categoría
    if (filtros.categoria !== 'todas' && b.categoria !== filtros.categoria) {
      return false;
    }

    // Filtro por subcategoría explícita
    if (filtros.subcategoria && filtros.subcategoria !== 'todas') {
      if ((b.subcategoria ?? '') !== filtros.subcategoria) return false;
    }

    // Filtro por favoritos
    if (filtros.soloFavoritos && !b.esFavorito) {
      return false;
    }

    // Filtro por stock bajo
    if (filtros.soloStockBajo && !estaEnAlertaStockBajo(b)) {
      return false;
    }

    // Filtro por estado de archivado (activas por defecto)
    const estado = filtros.estadoBotella ?? 'activas';
    if (estado === 'activas' && b.archivada) {
      return false;
    }
    if (estado === 'archivadas' && !b.archivada) {
      return false;
    }

    return true;
  });

  return filtradas.sort((a, b) => {
    switch (filtros.orden) {
      case 'nombre_asc':
        return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
      case 'nombre_desc':
        return b.nombre.localeCompare(a.nombre, 'es', { sensitivity: 'base' });
      case 'volumen_asc':
        return a.volumenRestanteMl - b.volumenRestanteMl;
      case 'volumen_desc':
        return b.volumenRestanteMl - a.volumenRestanteMl;
      case 'precio_asc':
        return (a.precioEstimado ?? 0) - (b.precioEstimado ?? 0);
      case 'precio_desc':
        return (b.precioEstimado ?? 0) - (a.precioEstimado ?? 0);
      case 'rating_desc':
      case 'rating_asc': {
        const rA = a.rating;
        const rB = b.rating;
        if (rA !== rB) {
          if (rA === undefined) return 1;
          if (rB === undefined) return -1;
          return filtros.orden === 'rating_desc' ? rB - rA : rA - rB;
        }
        return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
      }
      case 'fecha_desc':
        return new Date(b.fechaCreacion).getTime() - new Date(a.fechaCreacion).getTime();
      case 'fecha_asc':
        return new Date(a.fechaCreacion).getTime() - new Date(b.fechaCreacion).getTime();
      default:
        return 0;
    }
  });
}

export const InventarioFiltros: React.FC<InventarioFiltrosProps> = ({
  filtros,
  onChange,
  totalResultados,
  totalBebidas,
}) => {
  const categoriasCtx = useCategoriasOpcional();
  const [panelAbierto, setPanelAbierto] = useState(false);

  const listaCategorias = useMemo(() => {
    return categoriasCtx && categoriasCtx.categorias.length > 0
      ? categoriasCtx.categorias.map((c) => ({ value: c.id, label: c.nombre }))
      : CATEGORIAS_BEBIDA;
  }, [categoriasCtx?.categorias]);

  const subcategoriasDisponibles = useMemo(() => {
    const fuente =
      categoriasCtx && categoriasCtx.categorias.length > 0
        ? categoriasCtx.categorias
        : CATEGORIAS_PREDETERMINADAS;

    if (filtros.categoria !== 'todas') {
      const cat = fuente.find((c) => c.id === filtros.categoria);
      return cat?.subcategorias ?? [];
    }

    const unicas = new Set<string>();
    fuente.forEach((c) => (c.subcategorias ?? []).forEach((s) => unicas.add(s)));
    return Array.from(unicas).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [categoriasCtx?.categorias, filtros.categoria]);

  const handleBusquedaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({ ...filtros, busqueda: e.target.value });
  };

  const handleCategoriaChange = (categoria: CategoriaBebida | 'todas') => {
    let nuevaSubcategoria = filtros.subcategoria ?? 'todas';
    if (categoria !== 'todas' && nuevaSubcategoria !== 'todas') {
      const fuente =
        categoriasCtx && categoriasCtx.categorias.length > 0
          ? categoriasCtx.categorias
          : CATEGORIAS_PREDETERMINADAS;
      const cat = fuente.find((c) => c.id === categoria);
      if (!cat?.subcategorias?.includes(nuevaSubcategoria)) {
        nuevaSubcategoria = 'todas';
      }
    }
    onChange({ ...filtros, categoria, subcategoria: nuevaSubcategoria });
  };

  const handleToggleFavoritos = () => {
    onChange({ ...filtros, soloFavoritos: !filtros.soloFavoritos });
  };

  const handleToggleStockBajo = () => {
    onChange({ ...filtros, soloStockBajo: !filtros.soloStockBajo });
  };

  const handleOrdenChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange({ ...filtros, orden: e.target.value as CriterioOrden });
  };

  const handleLimpiarFiltros = () => {
    onChange({
      busqueda: '',
      categoria: 'todas',
      subcategoria: 'todas',
      soloFavoritos: false,
      soloStockBajo: false,
      estadoBotella: 'activas',
      orden: 'nombre_asc',
    });
  };

  // Contador N de filtros activos exclusivamente dentro del panel colapsable
  const cantidadFiltrosPanel =
    (filtros.subcategoria && filtros.subcategoria !== 'todas' ? 1 : 0) +
    (filtros.estadoBotella !== undefined && filtros.estadoBotella !== 'activas' ? 1 : 0) +
    (filtros.orden !== 'nombre_asc' ? 1 : 0);

  const hayFiltrosActivos =
    filtros.busqueda !== '' ||
    filtros.categoria !== 'todas' ||
    (filtros.subcategoria !== undefined && filtros.subcategoria !== 'todas') ||
    filtros.soloFavoritos ||
    Boolean(filtros.soloStockBajo) ||
    (filtros.estadoBotella !== undefined && filtros.estadoBotella !== 'activas') ||
    filtros.orden !== 'nombre_asc';

  return (
    <div
      data-testid="inventario-filtros-sticky"
      className="sticky top-[64px] sm:top-[68px] z-[8] flex flex-col gap-2.5 p-3 sm:p-4 rounded-2xl bg-surface-container/95 backdrop-blur-sm border border-outline shadow-xs"
    >
      {/* Fila principal: Buscador + botón Filtros (N) */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-3 flex items-center text-on-surface-variant pointer-events-none text-sm"
          >
            🔍
          </span>
          <input
            type="text"
            value={filtros.busqueda}
            onChange={handleBusquedaChange}
            placeholder="Buscar por nombre, marca o subcategoría..."
            className="w-full pl-9 pr-8 py-2 bg-surface border border-outline rounded-xl text-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary transition-colors"
          />
          {filtros.busqueda && (
            <button
              type="button"
              onClick={() => onChange({ ...filtros, busqueda: '' })}
              className="absolute inset-y-0 right-2.5 flex items-center text-on-surface-variant hover:text-on-surface text-xs cursor-pointer"
              aria-label="Limpiar búsqueda"
            >
              ✕
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPanelAbierto((prev) => !prev)}
          aria-expanded={panelAbierto}
          aria-controls="panel-filtros-avanzados"
          data-testid="btn-toggle-filtros"
          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-colors cursor-pointer ${
            panelAbierto || cantidadFiltrosPanel > 0
              ? 'bg-primary-container text-on-primary-container border-primary'
              : 'bg-surface text-on-surface border-outline hover:bg-surface-container-high'
          }`}
        >
          <span aria-hidden="true">☰</span>
          <span>Filtros ({cantidadFiltrosPanel})</span>
        </button>
      </div>

      {/* Panel colapsable de filtros avanzados */}
      {panelAbierto && (
        <div
          id="panel-filtros-avanzados"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-outline/70 max-h-[60vh] overflow-y-auto"
        >
          {/* Subcategoría */}
          <div className="flex flex-col gap-1">
            <label htmlFor="subcategoria-select" className="text-[11px] font-medium text-on-surface-variant">
              Subcategoría
            </label>
            <select
              id="subcategoria-select"
              value={filtros.subcategoria ?? 'todas'}
              onChange={(e) => onChange({ ...filtros, subcategoria: e.target.value })}
              className="bg-surface border border-outline rounded-xl px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="todas">Todas</option>
              {subcategoriasDisponibles.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          {/* Estado de Botella (Activas / Archivadas / Todas) */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-on-surface-variant">Estado</span>
            <div className="flex items-center bg-surface border border-outline rounded-xl p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChange({ ...filtros, estadoBotella: 'activas' })}
                className={`flex-1 px-2 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  (filtros.estadoBotella ?? 'activas') === 'activas'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Activas
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...filtros, estadoBotella: 'archivadas' })}
                className={`flex-1 px-2 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  filtros.estadoBotella === 'archivadas'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Archivadas
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...filtros, estadoBotella: 'todas' })}
                aria-label="Todas las botellas"
                className={`flex-1 px-2 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  filtros.estadoBotella === 'todas'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Todas
              </button>
            </div>
          </div>

          {/* Ordenamiento */}
          <div className="flex flex-col gap-1">
            <label htmlFor="orden-select" className="text-[11px] font-medium text-on-surface-variant">
              Ordenar por
            </label>
            <select
              id="orden-select"
              value={filtros.orden}
              onChange={handleOrdenChange}
              className="bg-surface border border-outline rounded-xl px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="nombre_asc">Nombre (A - Z)</option>
              <option value="nombre_desc">Nombre (Z - A)</option>
              <option value="volumen_desc">Volumen restante (Mayor)</option>
              <option value="volumen_asc">Volumen restante (Menor)</option>
              <option value="precio_desc">Precio (Mayor)</option>
              <option value="precio_asc">Precio (Menor)</option>
              <option value="rating_desc">Calificación (Mejor calificadas)</option>
              <option value="rating_asc">Calificación (Menor calificadas)</option>
              <option value="fecha_desc">Fecha de alta (Más reciente)</option>
              <option value="fecha_asc">Fecha de alta (Más antiguo)</option>
            </select>
          </div>
        </div>
      )}

      {/* Chips rápidos */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
        <button
          type="button"
          onClick={() => handleCategoriaChange('todas')}
          className={`px-3 py-1 rounded-full whitespace-nowrap font-medium transition-colors cursor-pointer border ${
            filtros.categoria === 'todas' && !filtros.soloStockBajo && !filtros.soloFavoritos
              ? 'bg-primary text-on-primary border-primary font-semibold shadow-xs'
              : 'bg-surface text-on-surface-variant border-outline hover:text-on-surface'
          }`}
        >
          Todas
        </button>

        <button
          type="button"
          onClick={handleToggleStockBajo}
          aria-pressed={Boolean(filtros.soloStockBajo)}
          className={`px-3 py-1 rounded-full whitespace-nowrap font-medium flex items-center gap-1.5 transition-colors cursor-pointer border ${
            filtros.soloStockBajo
              ? 'bg-status-amber/20 text-on-surface border-status-amber font-semibold shadow-xs'
              : 'bg-surface text-on-surface-variant border-outline hover:text-on-surface'
          }`}
        >
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-status-amber inline-block"
          />
          <span>Stock bajo</span>
        </button>

        <button
          type="button"
          onClick={handleToggleFavoritos}
          aria-pressed={filtros.soloFavoritos}
          className={`px-3 py-1 rounded-full whitespace-nowrap font-medium flex items-center gap-1 transition-colors cursor-pointer border ${
            filtros.soloFavoritos
              ? 'bg-status-rose/15 text-status-rose border-status-rose/40 font-semibold shadow-xs'
              : 'bg-surface text-on-surface-variant border-outline hover:text-on-surface'
          }`}
        >
          <span aria-hidden="true">{filtros.soloFavoritos ? '♥' : '♡'}</span>
          <span>Favoritas</span>
        </button>

        {listaCategorias.map((cat) => (
          <button
            key={cat.value}
            type="button"
            onClick={() => handleCategoriaChange(cat.value)}
            className={`px-3 py-1 rounded-full whitespace-nowrap font-medium transition-colors cursor-pointer border ${
              filtros.categoria === cat.value
                ? 'bg-primary text-on-primary border-primary font-semibold shadow-xs'
                : 'bg-surface text-on-surface-variant border-outline hover:text-on-surface'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Conteo de Resultados y botón limpiar */}
      <div className="flex items-center justify-between text-xs text-on-surface-variant pt-1 border-t border-outline/70">
        <span>
          Mostrando <strong className="text-on-surface">{totalResultados}</strong> de {totalBebidas} botellas
        </span>
        {hayFiltrosActivos && (
          <button
            type="button"
            onClick={handleLimpiarFiltros}
            className="text-primary hover:text-primary-hover underline cursor-pointer"
          >
            Restablecer filtros
          </button>
        )}
      </div>
    </div>
  );
};
