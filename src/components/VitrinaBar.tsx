import React, { useEffect, useMemo, useState } from 'react';
import { useCategoriasOpcional } from '../context/InventoryContext';
import {
  Bebida,
  CategoriaBebida,
  CATEGORIAS_BEBIDA,
  calcularPorcentajeRestante,
  estaEnAlertaStockBajo,
} from '../domain/models/bebida';
import { BotellaRepisa } from './BotellaRepisa';

export interface VitrinaBarProps {
  bebidas: Bebida[];
  onSelectBebida: (bebida: Bebida) => void;
}

interface GrupoBebidas {
  id: string;
  label: string;
  orden: number;
  items: Bebida[];
}

const SUBCATEGORIA_SIN_ASIGNAR_ID = '__sin_subcategoria__';
const SUBCATEGORIA_SIN_ASIGNAR_LABEL = 'Sin subcategoría';

/**
 * Pie de botella renderizado directamente sobre el canto frontal 3D de la repisa
 * de madera (nombre corto + barra de nivel minimalista + indicadores pasivos).
 */
const EtiquetaEnRepisa: React.FC<{ bebida: Bebida; fluid?: boolean }> = ({
  bebida,
  fluid = false,
}) => {
  const porcentaje = calcularPorcentajeRestante(bebida);
  const bajoStock = estaEnAlertaStockBajo(bebida);
  const widthClass = fluid ? 'w-full' : 'w-[128px] sm:w-[144px] shrink-0';

  return (
    <div className={`${widthClass} px-1 text-center text-shelf-on`}>
      <p className="text-[11px] font-semibold truncate leading-tight" title={bebida.nombre}>
        {bebida.nombre}
      </p>
      <div className="flex items-center justify-center gap-1.5 mt-1">
        <div
          className="h-1.5 flex-1 max-w-[88px] rounded-full overflow-hidden bg-shelf-track"
          role="progressbar"
          aria-valuenow={porcentaje}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Nivel restante de ${bebida.nombre}`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              bajoStock ? 'bg-status-amber' : 'bg-primary'
            }`}
            style={{ width: `${porcentaje}%` }}
          />
        </div>
        {bajoStock && (
          <span
            role="img"
            className="w-2 h-2 rounded-full bg-status-amber shrink-0 ring-1 ring-black/15"
            title="Stock bajo"
            aria-label="Stock bajo"
          />
        )}
      </div>
      {(bebida.esFavorito || bebida.rating !== undefined || bebida.archivada) && (
        <div className="flex items-center justify-center gap-1.5 mt-1 text-[10px] leading-none text-shelf-on-muted tabular-nums">
          {bebida.esFavorito && (
            <span className="text-status-rose font-semibold" title="Favorita">
              ♥
            </span>
          )}
          {bebida.rating !== undefined && (
            <span className="font-semibold" title={`Calificación ${bebida.rating} de 5`}>
              ★ {bebida.rating}
            </span>
          )}
          {bebida.archivada && (
            <span className="font-medium opacity-90" title="Botella archivada">
              Arch.
            </span>
          )}
        </div>
      )}
    </div>
  );
};

interface RepisaHorizontalProps {
  titulo: string;
  items: Bebida[];
  testId: string;
  etiquetaAccion: string;
  onExpandir: () => void;
  onSelectBebida: (bebida: Bebida) => void;
}

const RepisaHorizontal: React.FC<RepisaHorizontalProps> = ({
  titulo,
  items,
  testId,
  etiquetaAccion,
  onExpandir,
  onSelectBebida,
}) => (
  <section aria-label={`Repisa ${titulo}`} className="space-y-2" data-testid={testId}>
    {/* Cabecera de la repisa */}
    <div className="flex items-center justify-between gap-2 px-0.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
        <span className="text-on-surface">{titulo}</span> · {items.length}
      </h3>
      <button
        type="button"
        onClick={onExpandir}
        className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md px-1"
      >
        {etiquetaAccion}
      </button>
    </div>

    {/* Contenedor con scroll horizontal sincronizado (fotos + canto frontal continuo) */}
    <div
      className="overflow-x-auto no-scrollbar pb-2 -mx-1 px-1"
      style={{ scrollSnapType: 'x proximity' }}
    >
      <div className="inline-flex flex-col min-w-full isolate">
        {/* Fila de botellas apoyadas sobre el borde superior de la madera */}
        <div className="flex items-end gap-3 px-2.5 relative z-[1]">
          {items.map((bebida) => (
            <div key={bebida.id} style={{ scrollSnapAlign: 'start' }}>
              <BotellaRepisa bebida={bebida} onSelect={onSelectBebida} />
            </div>
          ))}
        </div>

        {/* Canto frontal 3D continuo de la repisa */}
        <div className="vitrina-shelf-plank relative z-0 -mt-2 rounded-lg px-2.5 pt-3 pb-2.5 flex items-start gap-3">
          {items.map((bebida) => (
            <EtiquetaEnRepisa key={`label-${bebida.id}`} bebida={bebida} />
          ))}
        </div>
      </div>
    </div>
  </section>
);

interface GrillaBotellasProps {
  items: Bebida[];
  onSelectBebida: (bebida: Bebida) => void;
}

const GrillaBotellas: React.FC<GrillaBotellasProps> = ({ items, onSelectBebida }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-5">
    {items.map((bebida) => (
      <div key={bebida.id} className="flex flex-col isolate">
        <div className="px-1.5 relative z-[1]">
          <BotellaRepisa bebida={bebida} onSelect={onSelectBebida} fluid />
        </div>
        <div className="vitrina-shelf-plank relative z-0 -mt-2 rounded-lg px-2 pt-3 pb-2">
          <EtiquetaEnRepisa bebida={bebida} fluid />
        </div>
      </div>
    ))}
  </div>
);

export const VitrinaBar: React.FC<VitrinaBarProps> = ({ bebidas, onSelectBebida }) => {
  const categoriasCtx = useCategoriasOpcional();
  const [categoriaExpandida, setCategoriaExpandida] = useState<string | null>(null);
  const [subcategoriaExpandida, setSubcategoriaExpandida] = useState<string | null>(null);

  const grupos: GrupoBebidas[] = useMemo(() => {
    const meta = new Map<string, { label: string; orden: number }>();

    if (categoriasCtx && categoriasCtx.categorias.length > 0) {
      categoriasCtx.categorias.forEach((c) => {
        meta.set(c.id, { label: c.nombre, orden: c.orden });
      });
    } else {
      CATEGORIAS_BEBIDA.forEach((c, idx) => {
        meta.set(c.value, { label: c.label, orden: idx + 1 });
      });
    }

    const fallbackId: CategoriaBebida = 'otro';
    const fallbackLabel = meta.get(fallbackId)?.label ?? 'Otro';
    const fallbackOrden = meta.get(fallbackId)?.orden ?? 999;

    const mapaGrupos = new Map<string, GrupoBebidas>();

    for (const bebida of bebidas) {
      const info = meta.get(bebida.categoria);
      const idGrupo = info ? bebida.categoria : fallbackId;
      const labelGrupo = info ? info.label : fallbackLabel;
      const ordenGrupo = info ? info.orden : fallbackOrden;

      if (!mapaGrupos.has(idGrupo)) {
        mapaGrupos.set(idGrupo, {
          id: idGrupo,
          label: labelGrupo,
          orden: ordenGrupo,
          items: [],
        });
      }
      mapaGrupos.get(idGrupo)!.items.push(bebida);
    }

    return Array.from(mapaGrupos.values()).sort((a, b) => {
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
    });
  }, [bebidas, categoriasCtx?.categorias]);

  const grupoActivo = useMemo(
    () => (categoriaExpandida ? grupos.find((g) => g.id === categoriaExpandida) ?? null : null),
    [categoriaExpandida, grupos]
  );

  // Agrupación por subcategoría dentro de la categoría expandida
  const subgrupos: GrupoBebidas[] = useMemo(() => {
    if (!grupoActivo) return [];

    const mapaSub = new Map<string, GrupoBebidas>();
    for (const bebida of grupoActivo.items) {
      const nombreLimpio = bebida.subcategoria?.trim();
      const idSub = nombreLimpio ? nombreLimpio.toLowerCase() : SUBCATEGORIA_SIN_ASIGNAR_ID;
      const labelSub = nombreLimpio || SUBCATEGORIA_SIN_ASIGNAR_LABEL;

      if (!mapaSub.has(idSub)) {
        mapaSub.set(idSub, {
          id: idSub,
          label: labelSub,
          orden: nombreLimpio ? 0 : 1, // "Sin subcategoría" siempre al final
          items: [],
        });
      }
      mapaSub.get(idSub)!.items.push(bebida);
    }

    return Array.from(mapaSub.values()).sort((a, b) => {
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
    });
  }, [grupoActivo]);

  const subgrupoActivo = useMemo(
    () =>
      subcategoriaExpandida
        ? subgrupos.find((s) => s.id === subcategoriaExpandida) ?? null
        : null,
    [subcategoriaExpandida, subgrupos]
  );

  // Si la categoría expandida queda vacía tras un filtro, volver automáticamente a la Vitrina
  useEffect(() => {
    if (categoriaExpandida && !grupoActivo) {
      setCategoriaExpandida(null);
      setSubcategoriaExpandida(null);
    }
  }, [categoriaExpandida, grupoActivo]);

  // Si la subcategoría expandida queda vacía tras un filtro, volver a la categoría
  useEffect(() => {
    if (subcategoriaExpandida && !subgrupoActivo) {
      setSubcategoriaExpandida(null);
    }
  }, [subcategoriaExpandida, subgrupoActivo]);

  if (grupos.length === 0) {
    return null;
  }

  // Nivel 3: Vista expandida de una subcategoría concreta (grilla vertical)
  if (grupoActivo && subgrupoActivo) {
    return (
      <section
        aria-label={`${grupoActivo.label} - ${subgrupoActivo.label}`}
        className="space-y-4"
        data-testid={`vitrina-subcategoria-${subgrupoActivo.id}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubcategoriaExpandida(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary bg-surface-container border border-outline rounded-full hover:bg-surface-container-high transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>←</span>
              <span>Volver a {grupoActivo.label}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubcategoriaExpandida(null);
                setCategoriaExpandida(null);
              }}
              className="text-xs font-medium text-on-surface-variant hover:text-primary hover:underline cursor-pointer"
            >
              Vitrina
            </button>
          </div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            {grupoActivo.label} / <span className="text-on-surface">{subgrupoActivo.label}</span> ·{' '}
            {subgrupoActivo.items.length}
          </h3>
        </div>

        <GrillaBotellas items={subgrupoActivo.items} onSelectBebida={onSelectBebida} />
      </section>
    );
  }

  // Nivel 2: Vista expandida de una categoría (repisas por subcategoría si tiene subcategorías; si no, grilla directa)
  if (grupoActivo) {
    const tieneSubcategoriasUtiles = subgrupos.some((s) => s.id !== SUBCATEGORIA_SIN_ASIGNAR_ID);

    return (
      <section
        aria-label={`Categoría ${grupoActivo.label}`}
        className="space-y-5"
        data-testid={`vitrina-expandida-${grupoActivo.id}`}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSubcategoriaExpandida(null);
              setCategoriaExpandida(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary bg-surface-container border border-outline rounded-full hover:bg-surface-container-high transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>←</span>
            <span>Volver a Vitrina</span>
          </button>
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            <span className="text-on-surface">{grupoActivo.label}</span> · {grupoActivo.items.length}
          </h3>
        </div>

        {tieneSubcategoriasUtiles ? (
          <div className="space-y-6">
            {subgrupos.map((sub) => (
              <RepisaHorizontal
                key={sub.id}
                titulo={sub.label}
                items={sub.items}
                testId={`repisa-sub-${sub.id}`}
                etiquetaAccion="Ver más →"
                onExpandir={() => setSubcategoriaExpandida(sub.id)}
                onSelectBebida={onSelectBebida}
              />
            ))}
          </div>
        ) : (
          <GrillaBotellas items={grupoActivo.items} onSelectBebida={onSelectBebida} />
        )}
      </section>
    );
  }

  // Nivel 1: Vista principal Vitrina de Bar con repisas horizontales por categoría
  return (
    <div className="space-y-6" data-testid="vitrina-bar">
      {grupos.map((grupo) => (
        <RepisaHorizontal
          key={grupo.id}
          titulo={grupo.label}
          items={grupo.items}
          testId={`repisa-${grupo.id}`}
          etiquetaAccion="Ver todas →"
          onExpandir={() => {
            setSubcategoriaExpandida(null);
            setCategoriaExpandida(grupo.id);
          }}
          onSelectBebida={onSelectBebida}
        />
      ))}
    </div>
  );
};
