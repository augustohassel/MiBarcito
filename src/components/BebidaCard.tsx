import React, { useEffect, useState } from 'react';
import { useCategoriasOpcional } from '../context/InventoryContext';
import {
  Bebida,
  ajustarVolumenRapido,
  calcularPorcentajeRestante,
  CATEGORIAS_BEBIDA,
  estaEnAlertaStockBajo,
} from '../domain/models/bebida';
import { CATEGORIAS_PREDETERMINADAS } from '../domain/models/categoria';
import { StarRating } from './StarRating';

export interface BebidaCardProps {
  bebida: Bebida;
  onEditar: (bebida: Bebida) => void;
  onEliminar: (bebida: Bebida) => void;
  onToggleFavorito: (bebida: Bebida) => void;
  onAjustarVolumen: (bebida: Bebida, nuevoVolumenMl: number) => void;
  onVerFicha?: (bebida: Bebida) => void;
  onToggleArchivar?: (bebida: Bebida) => void;
  onCambiarRating?: (bebida: Bebida, nuevoRating?: number) => void;
}

export const BebidaCard: React.FC<BebidaCardProps> = ({
  bebida,
  onEditar,
  onEliminar,
  onToggleFavorito,
  onAjustarVolumen,
  onVerFicha,
  onToggleArchivar,
  onCambiarRating,
}) => {
  const porcentaje = calcularPorcentajeRestante(bebida);
  const bajoStock = estaEnAlertaStockBajo(bebida);
  const [fotoError, setFotoError] = useState(false);
  const [ajustandoNivel, setAjustandoNivel] = useState(false);

  const umbralPct =
    bebida.stockMinimoMl !== undefined &&
    bebida.stockMinimoMl > 0 &&
    bebida.volumenTotalMl > 0
      ? Math.min(100, Math.max(0, Math.round((bebida.stockMinimoMl / bebida.volumenTotalMl) * 100)))
      : 0;

  useEffect(() => {
    setFotoError(false);
  }, [bebida.foto]);

  const categoriasCtx = useCategoriasOpcional();
  const categoriaObj = categoriasCtx?.categorias.find((c) => c.id === bebida.categoria);
  const categoriaLabel =
    categoriaObj?.nombre ||
    CATEGORIAS_BEBIDA.find((c) => c.value === bebida.categoria)?.label ||
    bebida.categoria;

  const subcategoriasValidas =
    categoriaObj?.subcategorias ??
    CATEGORIAS_PREDETERMINADAS.find((c) => c.id === bebida.categoria)?.subcategorias ??
    [];
  const esSubcategoriaValida = Boolean(
    bebida.subcategoria && subcategoriasValidas.includes(bebida.subcategoria)
  );

  const handleModificarVolumen = (deltaMl: number) => {
    const nuevoVolumen = ajustarVolumenRapido(
      bebida.volumenRestanteMl,
      bebida.volumenTotalMl,
      deltaMl
    );
    if (nuevoVolumen !== bebida.volumenRestanteMl) {
      onAjustarVolumen(bebida, nuevoVolumen);
    }
  };

  const handleSetVolumenFijo = (porcentajeDeseado: number) => {
    const nuevoVolumen = Math.round((bebida.volumenTotalMl * porcentajeDeseado) / 100);
    if (nuevoVolumen !== bebida.volumenRestanteMl) {
      onAjustarVolumen(bebida, nuevoVolumen);
    }
  };

  return (
    <div
      data-testid={`bebida-card-${bebida.id}`}
      className={`rounded-2xl bg-surface-container border transition-all duration-200 flex flex-col overflow-hidden shadow-xs hover:border-primary/40 ${
        bebida.archivada
          ? 'opacity-75 border-outline/50 bg-surface-container-low'
          : bajoStock
          ? 'border-status-amber/60 shadow-status-amber/10'
          : 'border-outline'
      }`}
    >
      {/* Cabecera Visual Hero (Estantería Visual) */}
      <div className="relative h-48 w-full bg-surface-container-high border-b border-outline/60 overflow-hidden shrink-0">
        <div
          className={`w-full h-full ${onVerFicha ? 'cursor-pointer group/hero' : ''}`}
          onClick={() => onVerFicha?.(bebida)}
          role={onVerFicha ? 'button' : undefined}
          tabIndex={onVerFicha ? 0 : undefined}
          onKeyDown={(e) => {
            if (onVerFicha && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onVerFicha(bebida);
            }
          }}
          aria-label={onVerFicha ? `Ver ficha técnica de ${bebida.nombre}` : undefined}
        >
          {bebida.foto && !fotoError ? (
            <>
              <img
                src={bebida.foto}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45 pointer-events-none select-none"
              />
              <img
                src={bebida.foto}
                alt={`Botella de ${bebida.nombre}`}
                onError={() => setFotoError(true)}
                className="relative z-10 w-full h-full object-contain p-2 drop-shadow-sm transition-transform duration-200 group-hover/hero:scale-[1.03]"
              />
            </>
          ) : (
            <div
              data-testid="bebida-card-foto-placeholder"
              aria-hidden="true"
              className="w-full h-full flex items-center justify-center bg-gradient-to-br from-surface-container-high via-surface to-primary/10"
            >
              <span className="text-5xl opacity-55">🍾</span>
            </div>
          )}
        </div>

        {/* Badges flotantes sobre la foto */}
        <div className="absolute top-2.5 left-2.5 z-20 flex flex-col gap-1 pointer-events-none">
          {bebida.archivada && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface/90 backdrop-blur-xs text-on-surface-variant border border-outline shadow-xs flex items-center gap-1">
              📦 Archivada
            </span>
          )}
          {bajoStock && !bebida.archivada && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-status-amber/90 backdrop-blur-xs text-on-surface border border-status-amber shadow-xs flex items-center gap-1">
              ⚠️ Stock Bajo
            </span>
          )}
        </div>

        {/* Botón Favorito flotante */}
        <button
          type="button"
          onClick={() => onToggleFavorito(bebida)}
          className={`absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-full transition-colors cursor-pointer text-base flex items-center justify-center shadow-xs backdrop-blur-xs border ${
            bebida.esFavorito
              ? 'text-status-rose bg-surface/90 hover:bg-surface border-status-rose/40'
              : 'text-on-surface-variant hover:text-on-surface bg-surface/85 hover:bg-surface border-outline'
          }`}
          aria-label={bebida.esFavorito ? 'Quitar de favoritos' : 'Agregar a favoritos'}
          title={bebida.esFavorito ? 'Quitar de favoritos' : 'Agregar a favoritos'}
        >
          {bebida.esFavorito ? '♥' : '♡'}
        </button>
      </div>

      {/* Cuerpo */}
      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div className="space-y-2.5">
          {/* Badges de taxonomía y recompra */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-surface-container-high text-primary border border-outline">
              {categoriaLabel}
            </span>
            {esSubcategoriaValida && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-container-high text-secondary border border-outline">
                {bebida.subcategoria}
              </span>
            )}
            {bebida.recomprar === true && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-status-amber/15 text-status-amber border border-status-amber/30">
                Recomprar
              </span>
            )}
            {bebida.recomprar === false && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-surface text-on-surface-variant border border-outline">
                No recomprar
              </span>
            )}
          </div>

          {/* Título y Marca */}
          <div
            className={onVerFicha ? 'cursor-pointer group/title' : ''}
            onClick={() => onVerFicha?.(bebida)}
            role={onVerFicha ? 'button' : undefined}
            tabIndex={onVerFicha ? 0 : undefined}
            onKeyDown={(e) => {
              if (onVerFicha && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onVerFicha(bebida);
              }
            }}
            aria-label={onVerFicha ? `Abrir ficha técnica de ${bebida.nombre}` : undefined}
          >
            <h3
              className={`text-base font-bold text-on-surface leading-snug line-clamp-2 break-words ${
                onVerFicha ? 'group-hover/title:text-primary transition-colors' : ''
              }`}
              title={bebida.nombre}
            >
              {bebida.nombre}
            </h3>
            <p
              className="text-xs text-on-surface-variant line-clamp-1 break-words mt-0.5"
              title={bebida.marca}
            >
              {bebida.marca}
            </p>
          </div>

          {/* Calificación */}
          <div>
            <StarRating
              rating={bebida.rating}
              onChange={onCambiarRating ? (r) => onCambiarRating(bebida, r) : undefined}
              readOnly={!onCambiarRating}
              size="sm"
              label={`Calificación de ${bebida.nombre}`}
              testIdPrefix={`rating-bebida-${bebida.id}`}
            />
          </div>

          {bebida.notas && (
            <p
              data-testid="bebida-card-notas"
              className="text-[11px] text-on-surface-variant italic p-1.5 rounded-lg bg-surface/60 border border-outline/40 line-clamp-2"
              title={bebida.notas}
            >
              "{bebida.notas}"
            </p>
          )}

          {/* Nivel de botella (solo lectura al scrollear; controles protegidos tras botón "Ajustar") */}
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-on-surface-variant">Nivel de botella</span>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-on-surface tabular-nums">
                  {bebida.volumenRestanteMl} / {bebida.volumenTotalMl} ml ({porcentaje}%)
                </span>
                <button
                  type="button"
                  onClick={() => setAjustandoNivel((prev) => !prev)}
                  aria-expanded={ajustandoNivel}
                  aria-label={
                    ajustandoNivel
                      ? `Cerrar ajuste de nivel de ${bebida.nombre}`
                      : `Ajustar nivel de ${bebida.nombre}`
                  }
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border transition-colors cursor-pointer ${
                    ajustandoNivel
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface hover:bg-surface-container-high text-primary border-outline'
                  }`}
                >
                  {ajustandoNivel ? 'Listo' : 'Ajustar'}
                </button>
              </div>
            </div>

            {/* Barra de nivel solo lectura (siempre visible, segura para scroll en móvil) */}
            {!ajustandoNivel ? (
              <div className="relative w-full h-2.5 bg-surface-container-high rounded-full overflow-visible border border-outline">
                <div
                  className={`h-full transition-all duration-200 rounded-full ${
                    bajoStock
                      ? 'bg-gradient-to-r from-status-amber to-status-rose'
                      : 'bg-primary'
                  }`}
                  style={{ width: `${porcentaje}%` }}
                />
                {umbralPct > 0 && umbralPct < 100 && (
                  <div
                    aria-hidden="true"
                    title={`Alerta bajo: ${umbralPct}%`}
                    className="absolute top-[-2px] bottom-[-2px] w-0.5 bg-on-surface/45 rounded-full"
                    style={{ left: `${umbralPct}%` }}
                  />
                )}
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-surface border border-outline space-y-2.5 animate-in fade-in duration-150">
                <div className="relative flex items-center h-5">
                  <div className="w-full h-2.5 bg-surface-container-high rounded-full overflow-hidden border border-outline pointer-events-none">
                    <div
                      className={`h-full transition-all duration-150 rounded-full ${
                        bajoStock
                          ? 'bg-gradient-to-r from-status-amber to-status-rose'
                          : 'bg-primary'
                      }`}
                      style={{ width: `${porcentaje}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={bebida.volumenTotalMl}
                    step={Math.min(25, Math.max(1, bebida.volumenTotalMl))}
                    value={bebida.volumenRestanteMl}
                    onChange={(e) => {
                      const nuevo = Number(e.target.value);
                      if (nuevo !== bebida.volumenRestanteMl) {
                        onAjustarVolumen(bebida, nuevo);
                      }
                    }}
                    aria-label={`Nivel de ${bebida.nombre}`}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer peer"
                  />
                  <div
                    aria-hidden="true"
                    className={`absolute w-4 h-4 rounded-full bg-surface border-2 shadow-xs pointer-events-none transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${
                      bajoStock ? 'border-status-amber' : 'border-primary'
                    }`}
                    style={{ left: `calc(${porcentaje}% - 8px)` }}
                  />
                </div>

                {/* Atajos rápidos de 1 toque + ajuste fino */}
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={bebida.volumenRestanteMl <= 0}
                      onClick={() => handleSetVolumenFijo(0)}
                      className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-status-rose border border-outline transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      title="Marcar botella vacía (0%)"
                    >
                      Vacía
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetVolumenFijo(50)}
                      className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary border border-outline transition-colors cursor-pointer"
                      title="Ajustar al 50%"
                    >
                      ½
                    </button>
                    <button
                      type="button"
                      disabled={bebida.volumenRestanteMl >= bebida.volumenTotalMl}
                      onClick={() => handleSetVolumenFijo(100)}
                      className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-surface-container hover:bg-surface-container-high text-primary border border-outline transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      title="Llenar al 100%"
                    >
                      Llena
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={bebida.volumenRestanteMl <= 0}
                      onClick={() => handleModificarVolumen(-50)}
                      className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-surface-container-high hover:bg-surface text-on-surface border border-outline transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      title="Restar 50 ml"
                    >
                      -50 ml
                    </button>
                    <button
                      type="button"
                      disabled={bebida.volumenRestanteMl >= bebida.volumenTotalMl}
                      onClick={() => handleModificarVolumen(50)}
                      className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-surface-container-high hover:bg-surface text-on-surface border border-outline transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      title="Sumar 50 ml"
                    >
                      +50 ml
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pie compacto en una sola fila */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-outline/60 mt-1">
          <div className="text-[11px] text-on-surface-variant font-medium truncate">
            <span>
              {bebida.graduacionAlcoholica !== undefined
                ? `${bebida.graduacionAlcoholica}% ABV`
                : 'ABV N/D'}
            </span>
            <span className="mx-1.5 opacity-50">·</span>
            <span className="text-on-surface font-semibold">
              {bebida.precioEstimado !== undefined
                ? `$${bebida.precioEstimado.toLocaleString('es-AR')}`
                : 'N/D'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEditar(bebida)}
              className="p-1.5 text-xs text-on-surface-variant hover:text-primary bg-surface-container-high hover:bg-surface border border-outline rounded-lg transition-colors cursor-pointer"
              aria-label={`Editar ${bebida.nombre}`}
              title="Editar"
            >
              ✏️
            </button>
            {onToggleArchivar && (
              <button
                type="button"
                onClick={() => onToggleArchivar(bebida)}
                className={`p-1.5 text-xs border rounded-lg transition-colors cursor-pointer ${
                  bebida.archivada
                    ? 'text-primary bg-primary/10 hover:bg-primary/20 border-primary/30'
                    : 'text-on-surface-variant hover:text-on-surface bg-surface-container-high hover:bg-surface border-outline'
                }`}
                aria-label={bebida.archivada ? `Desarchivar ${bebida.nombre}` : `Archivar ${bebida.nombre}`}
                title={bebida.archivada ? 'Desarchivar' : 'Archivar'}
              >
                {bebida.archivada ? '📤' : '📦'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEliminar(bebida)}
              className="p-1.5 text-xs text-status-rose hover:bg-status-rose/15 bg-status-rose/10 border border-status-rose/30 rounded-lg transition-colors cursor-pointer"
              aria-label={`Eliminar ${bebida.nombre}`}
              title="Eliminar"
            >
              🗑️
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
