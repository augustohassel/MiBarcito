/**
 * Categorías de bebidas según el dominio de MiBarcito.
 * Ahora dinamizadas a través de la entidad Categoria y el repositorio correspondiente.
 */
export type CategoriaBebida = string;

export const CATEGORIAS_BEBIDA: { value: CategoriaBebida; label: string }[] = [
  { value: 'destilado', label: 'Destilado' },
  { value: 'licor', label: 'Licor' },
  { value: 'vino', label: 'Vino' },
  { value: 'cerveza', label: 'Cerveza' },
  { value: 'aperitivo_bitter', label: 'Aperitivo / Bitter' },
  { value: 'mixer_sin_alcohol', label: 'Mixer sin Alcohol' },
  { value: 'syrup_endulzante', label: 'Syrup / Endulzante' },
  { value: 'otro', label: 'Otro' },
];

/**
 * Entidad de dominio: Bebida (Ítem de Inventario)
 * Referencia: docs/glosario.md - Bebida (Ítem de Inventario)
 */
export interface Bebida {
  id: string;
  nombre: string;
  marca: string;
  categoria: CategoriaBebida;
  subcategoria?: string;
  volumenTotalMl: number;
  volumenRestanteMl: number;
  graduacionAlcoholica?: number;
  precioEstimado?: number;
  stockMinimoMl?: number;
  esFavorito?: boolean;
  rating?: number;
  notas?: string;
  foto?: string;
  archivada?: boolean;
  recomprar?: boolean;
  fechaCreacion: string;
  fechaActualizacion: string;
}

const DATA_URL_FOTO_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

/**
 * Normaliza el campo foto: cadena vacía/espacios se convierten en undefined.
 */
export function normalizarFoto(foto?: string): string | undefined {
  if (typeof foto !== 'string') return undefined;
  const trimmed = foto.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Verifica que una cadena sea un Data URL base64 válido en formato JPEG, PNG o WebP.
 */
export function esDataUrlFotoValido(foto: string): boolean {
  return DATA_URL_FOTO_REGEX.test(foto.trim());
}

/**
 * Errores de validación de una bebida por campo
 */
export type ErroresValidacionBebida = Partial<Record<keyof Bebida | 'general', string>>;

/**
 * Función pura para validar datos de una bebida.
 * Previene inconsistencias, volúmenes incoherentes y graduación fuera de rango.
 * Acepta opcionalmente la lista de IDs de categorías válidas disponibles en el sistema.
 */
export function validarBebida(
  datos: Partial<Bebida>,
  categoriasValidas?: string[]
): ErroresValidacionBebida {
  const errores: ErroresValidacionBebida = {};

  // Validaciones obligatorias de texto
  if (!datos.nombre || datos.nombre.trim().length === 0) {
    errores.nombre = 'El nombre de la bebida es obligatorio';
  }

  if (!datos.marca || datos.marca.trim().length === 0) {
    errores.marca = 'La marca es obligatoria';
  }

  if (!datos.categoria || datos.categoria.trim().length === 0) {
    errores.categoria = 'Debe seleccionar una categoría válida';
  } else if (categoriasValidas && !categoriasValidas.includes(datos.categoria)) {
    errores.categoria = 'Debe seleccionar una categoría válida';
  }

  // Volumen total
  if (datos.volumenTotalMl === undefined || datos.volumenTotalMl === null || Number.isNaN(datos.volumenTotalMl)) {
    errores.volumenTotalMl = 'El volumen total es obligatorio';
  } else if (datos.volumenTotalMl <= 0) {
    errores.volumenTotalMl = 'El volumen total debe ser mayor a 0 ml';
  }

  // Volumen restante
  if (datos.volumenRestanteMl === undefined || datos.volumenRestanteMl === null || Number.isNaN(datos.volumenRestanteMl)) {
    errores.volumenRestanteMl = 'El volumen restante es obligatorio';
  } else if (datos.volumenRestanteMl < 0) {
    errores.volumenRestanteMl = 'El volumen restante no puede ser negativo';
  } else if (
    datos.volumenTotalMl !== undefined &&
    datos.volumenTotalMl > 0 &&
    datos.volumenRestanteMl > datos.volumenTotalMl
  ) {
    errores.volumenRestanteMl = 'El volumen restante no puede superar el volumen total';
  }

  // Graduación alcohólica (opcional pero con rango estricto 0 - 100%)
  if (datos.graduacionAlcoholica !== undefined && datos.graduacionAlcoholica !== null && !Number.isNaN(datos.graduacionAlcoholica)) {
    if (datos.graduacionAlcoholica < 0 || datos.graduacionAlcoholica > 100) {
      errores.graduacionAlcoholica = 'La graduación alcohólica debe ubicarse entre 0% y 100%';
    }
  }

  // Precio estimado (opcional)
  if (datos.precioEstimado !== undefined && datos.precioEstimado !== null && !Number.isNaN(datos.precioEstimado)) {
    if (datos.precioEstimado < 0) {
      errores.precioEstimado = 'El precio estimado no puede ser negativo';
    }
  }

  // Stock mínimo (opcional)
  if (datos.stockMinimoMl !== undefined && datos.stockMinimoMl !== null && !Number.isNaN(datos.stockMinimoMl)) {
    if (datos.stockMinimoMl < 0) {
      errores.stockMinimoMl = 'El stock mínimo no puede ser negativo';
    }
  }

  // Subcategoría (opcional)
  if (datos.subcategoria !== undefined && datos.subcategoria !== null) {
    if (datos.subcategoria.trim().length > 50) {
      errores.subcategoria = 'La subcategoría no puede superar los 50 caracteres';
    }
  }

  // Notas / descripción (opcional, máx. 500 caracteres)
  if (datos.notas !== undefined && datos.notas !== null) {
    if (datos.notas.trim().length > 500) {
      errores.notas = 'Las notas no pueden superar los 500 caracteres';
    }
  }

  // Calificación por estrellas (opcional, entero entre 1 y 5)
  if (datos.rating !== undefined && datos.rating !== null) {
    if (!Number.isInteger(datos.rating) || datos.rating < 1 || datos.rating > 5) {
      errores.rating = 'La calificación debe ser un número entero entre 1 y 5 estrellas';
    }
  }

  // Fotografía opcional (Data URL base64 JPEG, PNG o WebP)
  const fotoNormalizada = normalizarFoto(datos.foto);
  if (fotoNormalizada !== undefined && !esDataUrlFotoValido(fotoNormalizada)) {
    errores.foto = 'La fotografía debe ser una imagen JPEG, PNG o WebP válida';
  }

  return errores;
}

/**
 * Función de utilidad para ajustar rápidamente el volumen restante dentro de límites [0, volumenTotalMl]
 */
export function ajustarVolumenRapido(
  volumenActual: number,
  volumenTotal: number,
  deltaMl: number
): number {
  const nuevoVolumen = volumenActual + deltaMl;
  return Math.min(volumenTotal, Math.max(0, nuevoVolumen));
}

/**
 * Función de utilidad de dominio para verificar si una bebida está en alerta de stock bajo.
 * Las botellas archivadas quedan expresamente excluidas de las alertas de stock.
 */
export function estaEnAlertaStockBajo(bebida: Bebida): boolean {
  if (bebida.archivada) {
    return false;
  }
  if (bebida.stockMinimoMl === undefined || bebida.stockMinimoMl <= 0) {
    return false;
  }
  return bebida.volumenRestanteMl <= bebida.stockMinimoMl;
}

/**
 * Función de utilidad de dominio para calcular porcentaje restante
 */
export function calcularPorcentajeRestante(bebida: Bebida): number {
  if (bebida.volumenTotalMl <= 0) return 0;
  const porcentaje = (bebida.volumenRestanteMl / bebida.volumenTotalMl) * 100;
  return Math.min(100, Math.max(0, Math.round(porcentaje)));
}

/**
 * Normaliza un texto para comparación de identidad comercial (minúsculas, sin diacríticos, espacios simples).
 */
export function normalizarClaveProducto(texto?: string): string {
  if (!texto) return '';
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Calcula una clave única normalizada de producto comercial a partir de marca y nombre
 * para sincronizar y heredar calificaciones entre botellas equivalentes de la despensa.
 */
export function obtenerClaveProductoBebida(
  bebida: Pick<Bebida, 'marca' | 'nombre'>
): string {
  const marcaNorm = normalizarClaveProducto(bebida.marca);
  const nombreNorm = normalizarClaveProducto(bebida.nombre);
  if (!marcaNorm || !nombreNorm) return '';
  return `${marcaNorm}::${nombreNorm}`;
}
