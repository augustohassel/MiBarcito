import React, { useEffect, useState } from 'react';
import { Bebida, estaEnAlertaStockBajo } from '../domain/models/bebida';

export interface BotellaRepisaProps {
  bebida: Bebida;
  onSelect: (bebida: Bebida) => void;
  /** Cuando es true, la tarjeta ocupa el ancho completo de su celda en la grilla expandida. */
  fluid?: boolean;
}

/**
 * Renderiza la foto limpia de una botella (aspect-[3/4], object-contain) sin
 * botones ni iconos superpuestos, lista para apoyarse sobre una repisa de bar.
 */
export const BotellaRepisa: React.FC<BotellaRepisaProps> = ({
  bebida,
  onSelect,
  fluid = false,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [bebida.foto]);

  const bajoStock = estaEnAlertaStockBajo(bebida);
  const widthClass = fluid ? 'w-full' : 'w-[128px] sm:w-[144px] shrink-0';

  return (
    <button
      type="button"
      onClick={() => onSelect(bebida)}
      data-testid={`botella-repisa-${bebida.id}`}
      aria-label={`Ver ficha técnica de ${bebida.nombre}${bebida.marca ? ` (${bebida.marca})` : ''}${bajoStock ? ', stock bajo' : ''}${bebida.esFavorito ? ', favorita' : ''}${bebida.rating !== undefined ? `, ${bebida.rating} estrellas` : ''}`}
      className={`${widthClass} group flex flex-col items-center text-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded-xl transition-transform duration-200 hover:-translate-y-1 active:scale-[0.97]`}
    >
      {/* Marco vertical de fotografía — 100% limpio sin controles ni iconos */}
      <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden border-2 border-surface-container bg-surface-container-high shadow-md">
        {bebida.foto && !imgError ? (
          <>
            <img
              src={bebida.foto}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45 pointer-events-none select-none"
            />
            <img
              src={bebida.foto}
              alt={`Botella de ${bebida.nombre}`}
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
              className="relative z-10 w-full h-full object-contain p-1.5 drop-shadow-sm"
            />
          </>
        ) : (
          <div
            aria-hidden="true"
            className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-surface-container-high via-surface to-primary/10 px-2"
          >
            <span className="text-4xl opacity-60">🍾</span>
            <span className="mt-1 text-[10px] font-medium text-on-surface-variant line-clamp-2 leading-tight">
              {bebida.marca || bebida.nombre}
            </span>
          </div>
        )}
      </div>
    </button>
  );
};
