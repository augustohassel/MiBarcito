import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCategoriasOpcional } from '../context/InventoryContext';
import {
  Bebida,
  CategoriaBebida,
  CATEGORIAS_BEBIDA,
  ErroresValidacionBebida,
  validarBebida,
  calcularPorcentajeRestante,
  estaEnAlertaStockBajo,
  obtenerClaveProductoBebida,
  normalizarFoto,
} from '../domain/models/bebida';
import { CATEGORIAS_PREDETERMINADAS } from '../domain/models/categoria';
import { compressImageForStorage, isQuotaExceededError } from '../utils/image-processor';
import { analizarFotoBotella } from '../domain/services/gemini-botella.service';
import { hasGeminiApiKey } from '../infrastructure/ai/ai-config';
import { StarRating } from './StarRating';

export interface BebidaFormValues {
  id?: string;
  nombre: string;
  marca: string;
  categoria: CategoriaBebida;
  subcategoria?: string;
  volumenTotalMl: number;
  volumenRestanteMl: number;
  graduacionAlcoholica?: number;
  precioEstimado?: number;
  stockMinimoMl?: number;
  esFavorito: boolean;
  rating?: number;
  notas?: string;
  foto?: string;
  archivada?: boolean;
  recomprar?: boolean;
}

export interface BebidaFormModalProps {
  isOpen: boolean;
  bebidaAEditar?: Bebida | null;
  bebidasExistentes?: Bebida[];
  modoInicialLectura?: boolean;
  onSave: (datos: BebidaFormValues) => Promise<void> | void;
  onClose: () => void;
  fotoInicial?: File | null;
  onAbrirConfiguracionIa?: () => void;
  /** Acciones integradas en la Ficha Técnica (modo lectura). */
  onToggleFavorito?: (bebida: Bebida) => Promise<void> | void;
  onAjustarVolumen?: (bebida: Bebida, nuevoVolumenMl: number) => Promise<void> | void;
  onToggleArchivar?: (bebida: Bebida) => Promise<void> | void;
  onEliminar?: (bebida: Bebida) => void;
  onCambiarRating?: (bebida: Bebida, rating: number | undefined) => Promise<void> | void;
}

const VALORES_INICIALES: BebidaFormValues = {
  nombre: '',
  marca: '',
  categoria: 'destilado',
  subcategoria: '',
  volumenTotalMl: 750,
  volumenRestanteMl: 750,
  graduacionAlcoholica: undefined,
  precioEstimado: undefined,
  stockMinimoMl: 150,
  esFavorito: false,
  rating: undefined,
  notas: '',
  foto: undefined,
  archivada: false,
  recomprar: undefined,
};

export const BebidaFormModal: React.FC<BebidaFormModalProps> = ({
  isOpen,
  bebidaAEditar,
  bebidasExistentes,
  modoInicialLectura = false,
  onSave,
  onClose,
  fotoInicial,
  onAbrirConfiguracionIa,
  onToggleFavorito,
  onAjustarVolumen,
  onToggleArchivar,
  onEliminar,
  onCambiarRating,
}) => {
  const categoriasCtx = useCategoriasOpcional();
  const opcionesCategorias = useMemo(() => {
    return categoriasCtx && categoriasCtx.categorias.length > 0
      ? categoriasCtx.categorias.map((c) => ({ value: c.id, label: c.nombre }))
      : CATEGORIAS_BEBIDA;
  }, [categoriasCtx?.categorias]);

  const [formData, setFormData] = useState<BebidaFormValues>(VALORES_INICIALES);
  const [errores, setErrores] = useState<ErroresValidacionBebida>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const ratingTocadoManualmenteRef = useRef(false);
  const [isModoLectura, setIsModoLectura] = useState(() =>
    Boolean(modoInicialLectura && bebidaAEditar)
  );

  const obtenerRatingHeredado = (marca: string, nombre: string): number | undefined => {
    if (!bebidasExistentes || bebidasExistentes.length === 0) return undefined;
    const clave = obtenerClaveProductoBebida({ marca, nombre });
    if (!clave) return undefined;
    const hermana = bebidasExistentes.find(
      (b) => obtenerClaveProductoBebida(b) === clave && b.rating !== undefined
    );
    return hermana?.rating;
  };

  useEffect(() => {
    if (isOpen) {
      setIsModoLectura(Boolean(modoInicialLectura && bebidaAEditar));
    }
  }, [isOpen, modoInicialLectura, bebidaAEditar]);

  // Subcategorías disponibles según la categoría seleccionada
  const subcategoriasDisponibles = useMemo(() => {
    const cat = categoriasCtx?.categorias.find((c) => c.id === formData.categoria);
    return (
      cat?.subcategorias ??
      CATEGORIAS_PREDETERMINADAS.find((c) => c.id === formData.categoria)?.subcategorias ??
      []
    );
  }, [categoriasCtx?.categorias, formData.categoria]);

  // Estados de IA y Carga por Foto
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [fotoLoadError, setFotoLoadError] = useState(false);
  const [fichaFotoError, setFichaFotoError] = useState(false);
  const [quotaErrorPending, setQuotaErrorPending] = useState(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccessMessage, setAiSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFotoLoadError(false);
  }, [fotoPreview]);

  useEffect(() => {
    setFichaFotoError(false);
  }, [bebidaAEditar?.foto]);

  const [mostrarAjusteNivel, setMostrarAjusteNivel] = useState(false);
  const [volumenAjusteDraft, setVolumenAjusteDraft] = useState(0);
  const [guardandoAccion, setGuardandoAccion] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && bebidaAEditar) {
      setVolumenAjusteDraft(bebidaAEditar.volumenRestanteMl);
      setMostrarAjusteNivel(false);
      setErrorAccion(null);
    }
  }, [isOpen, bebidaAEditar?.id, bebidaAEditar?.volumenRestanteMl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && !guardandoAccion) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, guardandoAccion, onClose]);

  const ejecutarAccionRapida = async (accion: () => Promise<void> | void) => {
    setErrorAccion(null);
    setGuardandoAccion(true);
    try {
      await accion();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la acción.';
      setErrorAccion(msg);
    } finally {
      setGuardandoAccion(false);
    }
  };

  const procesarArchivoImagen = async (file: File) => {
    setAiError(null);
    setAiSuccessMessage(null);
    setQuotaErrorPending(false);

    try {
      const processed = await compressImageForStorage(file);
      setFotoPreview(processed.dataUrl);
      setFormData((prev) => ({
        ...prev,
        foto: processed.dataUrl,
      }));

      // En modo edición solo se actualiza la foto de la bebida sin disparar Gemini IA
      if (bebidaAEditar) {
        return;
      }

      if (!hasGeminiApiKey()) {
        setAiError(
          'Para el reconocimiento automático con IA, es necesario configurar una Gemini API Key.'
        );
        return;
      }

      setIsAnalyzingPhoto(true);

      const nombresCategorias = opcionesCategorias.map((c) => c.label);
      const todasSubcategorias = (categoriasCtx?.categorias ?? CATEGORIAS_PREDETERMINADAS).flatMap(
        (c) => c.subcategorias ?? []
      );

      const resultado = await analizarFotoBotella(
        {
          base64Data: processed.base64Data,
          mimeType: processed.mimeType,
        },
        {
          categoriasDisponibles: nombresCategorias,
          subcategoriasDisponibles: todasSubcategorias,
        }
      );

      if (!resultado.exito || !resultado.datos) {
        setAiError(
          resultado.error ||
            'No pudimos reconocer la etiqueta con claridad. Podés completar los campos manualmente con la foto de referencia.'
        );
        return;
      }

      const datos = resultado.datos;

      // Mapear categoría sugerida a una opción válida del bar
      let categoriaMapeada = formData.categoria;
      if (datos.categoriaSugerida) {
        const sugeridaLower = datos.categoriaSugerida.toLowerCase();
        const encontrada = opcionesCategorias.find(
          (c) =>
            c.label.toLowerCase() === sugeridaLower ||
            c.value.toLowerCase() === sugeridaLower ||
            c.label.toLowerCase().includes(sugeridaLower) ||
            sugeridaLower.includes(c.label.toLowerCase())
        );
        if (encontrada) {
          categoriaMapeada = encontrada.value as CategoriaBebida;
        }
      }

      // Obtener subcategorías válidas para la categoría inferida
      const catEncontradaObj = (categoriasCtx?.categorias ?? CATEGORIAS_PREDETERMINADAS).find(
        (c) => c.id === categoriaMapeada
      );
      const subcategoriasDeCategoria = catEncontradaObj?.subcategorias ?? [];

      let subcategoriaMapeada = '';
      if (datos.subcategoriaSugerida) {
        const sugLower = datos.subcategoriaSugerida.toLowerCase();
        const exactMatch = subcategoriasDeCategoria.find((s) => s.toLowerCase() === sugLower);
        if (exactMatch) {
          subcategoriaMapeada = exactMatch;
        } else {
          const matches = subcategoriasDeCategoria.filter(
            (s) => sugLower.includes(s.toLowerCase()) || s.toLowerCase().includes(sugLower)
          );
          if (matches.length > 0) {
            matches.sort((a, b) => b.length - a.length);
            subcategoriaMapeada = matches[0];
          }
        }
      }

      // Fallback por texto si no vino subcategoriaSugerida o no hizo match
      if (!subcategoriaMapeada && subcategoriasDeCategoria.length > 0) {
        const textoCompleto = `${datos.nombre || ''} ${datos.marca || ''} ${datos.notas || ''}`.toLowerCase();
        const matches = subcategoriasDeCategoria.filter((s) =>
          textoCompleto.includes(s.toLowerCase())
        );
        if (matches.length > 0) {
          matches.sort((a, b) => b.length - a.length);
          subcategoriaMapeada = matches[0];
        }
      }

      setFormData((prev) => {
        const nombreResuelto = datos.nombre || prev.nombre;
        const marcaResuelta = datos.marca || prev.marca;
        const ratingHeredado =
          !bebidaAEditar && !ratingTocadoManualmenteRef.current
            ? obtenerRatingHeredado(marcaResuelta, nombreResuelto)
            : undefined;
        return {
          ...prev,
          nombre: nombreResuelto,
          marca: marcaResuelta,
          categoria: categoriaMapeada,
          subcategoria: subcategoriaMapeada || prev.subcategoria,
          graduacionAlcoholica:
            datos.graduacionAlcoholica !== undefined
              ? datos.graduacionAlcoholica
              : prev.graduacionAlcoholica,
          precioEstimado:
            datos.precioEstimado !== undefined ? datos.precioEstimado : prev.precioEstimado,
          volumenTotalMl: datos.volumenTotalMl || prev.volumenTotalMl || 750,
          volumenRestanteMl: datos.volumenTotalMl || prev.volumenRestanteMl || 750,
          rating: ratingHeredado !== undefined ? ratingHeredado : prev.rating,
          notas: datos.notas || prev.notas,
        };
      });

      const notaGrounding = resultado.fuentePrecios
        ? ` (precio de mercado sugerido vía ${resultado.fuentePrecios})`
        : '';
      setAiSuccessMessage(
        `¡Botella reconocida con éxito!${notaGrounding} Revisá los datos antes de guardar.`
      );
    } catch (err) {
      console.error('Error al procesar la fotografía:', err);
      const mensaje =
        err instanceof Error && err.message
          ? err.message
          : 'Ocurrió un inconveniente al procesar la foto. Podés completar los datos manualmente con la imagen como guía.';
      setAiError(mensaje);
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  useEffect(() => {
    if (bebidaAEditar) {
      const cat = categoriasCtx?.categorias.find((c) => c.id === bebidaAEditar.categoria);
      const subcatsValidas =
        cat?.subcategorias ??
        CATEGORIAS_PREDETERMINADAS.find((c) => c.id === bebidaAEditar.categoria)?.subcategorias ??
        [];
      const subcategoriaValida =
        bebidaAEditar.subcategoria && subcatsValidas.includes(bebidaAEditar.subcategoria)
          ? bebidaAEditar.subcategoria
          : '';

      setFormData({
        id: bebidaAEditar.id,
        nombre: bebidaAEditar.nombre,
        marca: bebidaAEditar.marca,
        categoria: bebidaAEditar.categoria,
        subcategoria: subcategoriaValida,
        volumenTotalMl: bebidaAEditar.volumenTotalMl,
        volumenRestanteMl: bebidaAEditar.volumenRestanteMl,
        graduacionAlcoholica: bebidaAEditar.graduacionAlcoholica,
        precioEstimado: bebidaAEditar.precioEstimado,
        stockMinimoMl: bebidaAEditar.stockMinimoMl,
        esFavorito: bebidaAEditar.esFavorito ?? false,
        rating: bebidaAEditar.rating,
        notas: bebidaAEditar.notas ?? '',
        foto: normalizarFoto(bebidaAEditar.foto),
        archivada: bebidaAEditar.archivada ?? false,
        recomprar: bebidaAEditar.recomprar,
      });
      ratingTocadoManualmenteRef.current = false;
      setFotoPreview(normalizarFoto(bebidaAEditar.foto) ?? null);
      setQuotaErrorPending(false);
      setAiError(null);
      setAiSuccessMessage(null);
    } else {
      setFormData({
        ...VALORES_INICIALES,
        categoria: opcionesCategorias[0]?.value || 'destilado',
        subcategoria: '',
        rating: undefined,
        foto: undefined,
      });
      ratingTocadoManualmenteRef.current = false;
      setFotoPreview(null);
      setQuotaErrorPending(false);
      setAiError(null);
      setAiSuccessMessage(null);

      if (fotoInicial && isOpen) {
        procesarArchivoImagen(fotoInicial);
      }
    }
    setErrores({});
  }, [bebidaAEditar, isOpen, fotoInicial]);

  if (!isOpen) return null;

  const handleChange = (
    campo: keyof BebidaFormValues,
    valor: string | number | boolean | undefined
  ) => {
    const updated: BebidaFormValues = { ...formData, [campo]: valor };
    if (
      !bebidaAEditar &&
      !ratingTocadoManualmenteRef.current &&
      (campo === 'nombre' || campo === 'marca')
    ) {
      updated.rating = obtenerRatingHeredado(updated.marca, updated.nombre);
    }
    setFormData(updated);

    // Limpiar error del campo modificado si ya no aplica
    if (errores[campo as keyof ErroresValidacionBebida]) {
      const nuevosErrores = validarBebida(
        updated,
        opcionesCategorias.map((c) => c.value)
      );
      setErrores((prevErr) => ({
        ...prevErr,
        [campo]: nuevosErrores[campo as keyof ErroresValidacionBebida],
      }));
    }
  };

  const handleCategoriaChange = (nuevaCategoria: CategoriaBebida) => {
    // Al cambiar la categoría principal, se resetea la subcategoría para evitar combinaciones incoherentes
    const updated: BebidaFormValues = {
      ...formData,
      categoria: nuevaCategoria,
      subcategoria: '',
    };
    setFormData(updated);

    if (errores.categoria || errores.subcategoria) {
      const nuevosErrores = validarBebida(
        updated,
        opcionesCategorias.map((c) => c.value)
      );
      setErrores((prevErr) => ({
        ...prevErr,
        categoria: nuevosErrores.categoria,
        subcategoria: nuevosErrores.subcategoria,
      }));
    }
  };

  const handleLlenar100 = () => {
    handleChange('volumenRestanteMl', formData.volumenTotalMl);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files[0]) {
      procesarArchivoImagen(files[0]);
    }
    // Resetear valor para permitir seleccionar la misma imagen nuevamente
    e.target.value = '';
  };

  const construirDatosParaGuardar = (omitirFoto = false): BebidaFormValues => ({
    ...formData,
    subcategoria: formData.subcategoria?.trim() ? formData.subcategoria.trim() : undefined,
    notas: formData.notas?.trim() ? formData.notas.trim() : undefined,
    foto: omitirFoto ? undefined : normalizarFoto(formData.foto),
    archivada: formData.archivada ? true : undefined,
    recomprar: formData.recomprar,
  });

  const ejecutarGuardado = async (datosParaGuardar: BebidaFormValues) => {
    const resultadoErrores = validarBebida(
      datosParaGuardar,
      opcionesCategorias.map((c) => c.value)
    );

    if (Object.keys(resultadoErrores).length > 0) {
      setErrores(resultadoErrores);
      return;
    }

    try {
      setIsSubmitting(true);
      setQuotaErrorPending(false);
      await onSave(datosParaGuardar);
      onClose();
    } catch (err) {
      console.error('Error al guardar bebida:', err);
      if (isQuotaExceededError(err)) {
        setQuotaErrorPending(true);
        setErrores({
          general:
            'El almacenamiento local está lleno (QuotaExceededError). Podés guardar los datos textuales de la bebida sin la fotografía.',
        });
      } else {
        setErrores({ general: 'Ocurrió un error al guardar la bebida' });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await ejecutarGuardado(construirDatosParaGuardar(false));
  };

  const handleGuardarSinFoto = async () => {
    await ejecutarGuardado(construirDatosParaGuardar(true));
  };

  const handleQuitarFoto = () => {
    setFotoPreview(null);
    setFotoLoadError(false);
    setQuotaErrorPending(false);
    setFormData((prev) => ({
      ...prev,
      foto: undefined,
    }));
    setAiError(null);
    setAiSuccessMessage(null);
  };

  const esEdicion = Boolean(bebidaAEditar);

  // Datos calculados para la Ficha Técnica (modo lectura)
  const categoriaFicha = categoriasCtx?.categorias.find(
    (c) => c.id === (bebidaAEditar?.categoria || formData.categoria)
  );
  const categoriaFichaLabel =
    categoriaFicha?.nombre ||
    CATEGORIAS_BEBIDA.find(
      (c) => c.value === (bebidaAEditar?.categoria || formData.categoria)
    )?.label ||
    bebidaAEditar?.categoria ||
    formData.categoria;

  const subcatsValidasFicha =
    categoriaFicha?.subcategorias ??
    CATEGORIAS_PREDETERMINADAS.find((c) => c.id === bebidaAEditar?.categoria)?.subcategorias ??
    [];
  const subcategoriaFichaValida =
    bebidaAEditar?.subcategoria && subcatsValidasFicha.includes(bebidaAEditar.subcategoria)
      ? bebidaAEditar.subcategoria
      : null;

  const porcentajeFicha = bebidaAEditar ? calcularPorcentajeRestante(bebidaAEditar) : 0;
  const bajoStockFicha = bebidaAEditar ? estaEnAlertaStockBajo(bebidaAEditar) : false;

  if (isModoLectura && bebidaAEditar) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ficha-tecnica-title"
        onClick={() => {
          if (!guardandoAccion) onClose();
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end p-0 bg-on-surface/50 backdrop-blur-xs ficha-backdrop-enter"
      >
        <div
          className="w-full sm:max-w-md bg-surface-container border-t sm:border-t-0 sm:border-l border-outline rounded-t-3xl sm:rounded-t-none sm:rounded-l-3xl shadow-2xl p-5 sm:p-6 text-on-surface flex flex-col gap-4 max-h-[92vh] sm:max-h-full sm:h-full overflow-y-auto ficha-panel-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Indicador visual de bottom sheet en móvil */}
          <div className="sm:hidden flex justify-center -mt-2 mb-1" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-outline" />
          </div>

          {/* Cabecera del Panel de Ficha Técnica */}
          <div className="flex items-center justify-between border-b border-outline pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">📋</span>
              <div className="flex items-center gap-2">
                <h2 id="ficha-tecnica-title" className="text-lg font-bold text-on-surface">
                  Ficha Técnica
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant border border-outline">
                  Modo Lectura
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer"
              aria-label="Cerrar modal"
            >
              ✕
            </button>
          </div>

          {errorAccion && (
            <div
              role="alert"
              className="px-3 py-2 rounded-xl bg-status-rose/10 border border-status-rose/40 text-xs text-status-rose"
            >
              {errorAccion}
            </div>
          )}

          {/* Cuerpo de la Ficha Técnica */}
          <div className="space-y-4 flex-1">
            {/* Banner Visual Protagonista */}
            <div className="relative h-56 w-full rounded-xl overflow-hidden border border-outline bg-surface-container-high">
              {bebidaAEditar.foto && !fichaFotoError ? (
                <>
                  <img
                    src={bebidaAEditar.foto}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45 pointer-events-none select-none"
                  />
                  <img
                    src={bebidaAEditar.foto}
                    alt={`Botella de ${bebidaAEditar.nombre}`}
                    onError={() => setFichaFotoError(true)}
                    className="relative z-10 w-full h-full object-contain p-3 drop-shadow-sm"
                  />
                </>
              ) : (
                <div
                  aria-hidden="true"
                  className="w-full h-full flex items-center justify-center bg-gradient-to-br from-surface-container-high via-surface to-primary/10"
                >
                  <span className="text-6xl opacity-50">🍾</span>
                </div>
              )}

              {bajoStockFicha && (
                <span className="absolute bottom-3 left-3 z-20 text-[11px] font-bold px-2.5 py-1 rounded-full bg-status-amber/90 backdrop-blur-xs text-on-surface border border-status-amber shadow-xs flex items-center gap-1">
                  ⚠️ Stock Bajo
                </span>
              )}
              {bebidaAEditar.esFavorito && !onToggleFavorito && (
                <span
                  className="absolute top-3 right-3 z-20 text-xs font-semibold px-2.5 py-1 rounded-full bg-surface/90 backdrop-blur-xs text-status-rose border border-status-rose/40 shadow-xs flex items-center gap-1"
                  title="Bebida favorita"
                >
                  ♥ Favorito
                </span>
              )}
            </div>

            {/* Identidad + Favorito interactivo */}
            <div className="px-1 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-container-high text-primary border border-outline">
                    {categoriaFichaLabel}
                  </span>
                  {subcategoriaFichaValida && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant border border-outline">
                      {subcategoriaFichaValida}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-on-surface leading-snug" title={bebidaAEditar.nombre}>
                  {bebidaAEditar.nombre}
                </h3>
                <p className="text-sm text-on-surface-variant" title={bebidaAEditar.marca}>
                  {bebidaAEditar.marca}
                </p>
                <div className="mt-2">
                  <StarRating
                    rating={bebidaAEditar.rating}
                    readOnly={!onCambiarRating || guardandoAccion}
                    onChange={
                      onCambiarRating
                        ? (nuevoRating) =>
                            void ejecutarAccionRapida(() =>
                              onCambiarRating(bebidaAEditar, nuevoRating)
                            )
                        : undefined
                    }
                    size="sm"
                    showValue
                    testIdPrefix="ficha-rating"
                  />
                </div>
              </div>

              {onToggleFavorito && (
                <button
                  type="button"
                  disabled={guardandoAccion}
                  onClick={() =>
                    void ejecutarAccionRapida(() => onToggleFavorito(bebidaAEditar))
                  }
                  aria-label={
                    bebidaAEditar.esFavorito ? 'Quitar de favoritos' : 'Marcar como favorita'
                  }
                  aria-pressed={Boolean(bebidaAEditar.esFavorito)}
                  className={`shrink-0 w-10 h-10 rounded-full border flex items-center justify-center text-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    bebidaAEditar.esFavorito
                      ? 'bg-status-rose/15 border-status-rose/40 text-status-rose'
                      : 'bg-surface border-outline text-on-surface-variant hover:text-status-rose hover:border-status-rose/40'
                  }`}
                  title={bebidaAEditar.esFavorito ? 'Quitar de favoritos' : 'Marcar como favorita'}
                >
                  {bebidaAEditar.esFavorito ? '♥' : '♡'}
                </button>
              )}
            </div>

            {/* Nivel de Botella con umbral mínimo y ajuste bajo demanda */}
            {(() => {
              const umbralMin = bebidaAEditar.stockMinimoMl ?? 150;
              const umbralPct =
                bebidaAEditar.volumenTotalMl > 0
                  ? Math.min(100, Math.max(0, Math.round((umbralMin / bebidaAEditar.volumenTotalMl) * 100)))
                  : 0;
              const pctDraft =
                bebidaAEditar.volumenTotalMl > 0
                  ? Math.round((volumenAjusteDraft / bebidaAEditar.volumenTotalMl) * 100)
                  : 0;
              return (
                <div className="p-4 rounded-xl bg-surface border border-outline space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-on-surface-variant font-medium">Nivel de Botella</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-on-surface tabular-nums">
                        {bebidaAEditar.volumenRestanteMl} / {bebidaAEditar.volumenTotalMl} ml ({porcentajeFicha}%)
                      </span>
                      {onAjustarVolumen && (
                        <button
                          type="button"
                          onClick={() => {
                            setVolumenAjusteDraft(bebidaAEditar.volumenRestanteMl);
                            setMostrarAjusteNivel((prev) => !prev);
                          }}
                          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {mostrarAjusteNivel ? 'Cancelar' : 'Ajustar nivel'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative w-full h-3 bg-surface-container-high rounded-full border border-outline">
                    <div
                      className={`h-full transition-all duration-300 rounded-full ${
                        bajoStockFicha
                          ? 'bg-gradient-to-r from-status-amber to-status-rose'
                          : 'bg-primary'
                      }`}
                      style={{ width: `${porcentajeFicha}%` }}
                    />
                    {umbralPct > 0 && umbralPct < 100 && (
                      <div
                        aria-hidden="true"
                        className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-on-surface/50 rounded-full"
                        style={{ left: `${umbralPct}%` }}
                        title={`Umbral mínimo: ${umbralMin} ml`}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-0.5">
                    <span>Umbral de alerta mínima de reposición:</span>
                    <span className="font-semibold text-on-surface">
                      Mín. {umbralPct}% ({umbralMin} ml)
                    </span>
                  </div>

                  {mostrarAjusteNivel && onAjustarVolumen && (
                    <div className="pt-2.5 mt-1 border-t border-outline space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="ficha-slider-nivel" className="font-medium text-on-surface">
                          Nuevo volumen restante
                        </label>
                        <span className="font-bold text-primary tabular-nums">
                          {volumenAjusteDraft} ml ({pctDraft}%)
                        </span>
                      </div>
                      <input
                        id="ficha-slider-nivel"
                        type="range"
                        min={0}
                        max={bebidaAEditar.volumenTotalMl}
                        step={10}
                        value={volumenAjusteDraft}
                        onChange={(e) => setVolumenAjusteDraft(Number(e.target.value))}
                        className="w-full accent-primary cursor-pointer"
                      />
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setVolumenAjusteDraft(0)}
                            className="px-2 py-1 text-[11px] rounded-lg border border-outline bg-surface-container hover:bg-surface-container-high cursor-pointer"
                          >
                            Vacía
                          </button>
                          <button
                            type="button"
                            onClick={() => setVolumenAjusteDraft((v) => Math.max(0, v - 50))}
                            className="px-2 py-1 text-[11px] rounded-lg border border-outline bg-surface-container hover:bg-surface-container-high cursor-pointer"
                          >
                            -50 ml
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setVolumenAjusteDraft((v) =>
                                Math.min(bebidaAEditar.volumenTotalMl, v + 50)
                              )
                            }
                            className="px-2 py-1 text-[11px] rounded-lg border border-outline bg-surface-container hover:bg-surface-container-high cursor-pointer"
                          >
                            +50 ml
                          </button>
                          <button
                            type="button"
                            onClick={() => setVolumenAjusteDraft(bebidaAEditar.volumenTotalMl)}
                            className="px-2 py-1 text-[11px] rounded-lg border border-outline bg-surface-container hover:bg-surface-container-high cursor-pointer"
                          >
                            Llena
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={guardandoAccion}
                          onClick={() =>
                            void ejecutarAccionRapida(async () => {
                              await onAjustarVolumen(bebidaAEditar, volumenAjusteDraft);
                              setMostrarAjusteNivel(false);
                            })
                          }
                          className="px-3 py-1 text-[11px] font-semibold rounded-lg bg-primary hover:bg-primary-hover text-on-primary cursor-pointer disabled:opacity-50"
                        >
                          Aplicar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Grilla de Atributos */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider">
                  Graduación Alcohólica
                </span>
                <span className="text-sm sm:text-base font-bold text-on-surface mt-1 block">
                  {bebidaAEditar.graduacionAlcoholica !== undefined
                    ? `${bebidaAEditar.graduacionAlcoholica}% ABV`
                    : 'No especificada'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider">
                  Precio Estimado
                </span>
                <span className="text-sm sm:text-base font-bold text-on-surface mt-1 block">
                  {bebidaAEditar.precioEstimado !== undefined
                    ? `$${bebidaAEditar.precioEstimado.toLocaleString('es-AR')}`
                    : 'Sin cotizar'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider">
                  Categoría Maestra
                </span>
                <span className="text-sm font-semibold text-on-surface mt-1 block truncate">
                  {categoriaFichaLabel}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider">
                  Subcategoría
                </span>
                <span className="text-sm font-semibold text-on-surface mt-1 block truncate">
                  {subcategoriaFichaValida || 'Sin subcategoría'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider">
                  ¿Volverías a comprar?
                </span>
                <span className="text-sm font-semibold text-on-surface mt-1 block truncate">
                  {bebidaAEditar.recomprar === true
                    ? '✅ Sí, volvería a comprar'
                    : bebidaAEditar.recomprar === false
                    ? '❌ No volver a comprar'
                    : 'Sin definir'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider">
                  Estado
                </span>
                <span className="text-sm font-semibold text-on-surface mt-1 block truncate">
                  {bebidaAEditar.archivada ? '📦 Archivada en historial' : '🟢 Activa en despensa'}
                </span>
              </div>
            </div>

            {/* Notas de cata en Ficha Técnica */}
            {bebidaAEditar.notas && (
              <div className="p-3.5 rounded-xl bg-surface border border-outline">
                <span className="text-[11px] text-on-surface-variant block uppercase font-medium tracking-wider mb-1">
                  Notas de Cata / Descripción
                </span>
                <p className="text-xs text-on-surface italic leading-relaxed whitespace-pre-wrap">
                  "{bebidaAEditar.notas}"
                </p>
              </div>
            )}

            {/* Fechas de Auditoría */}
            {(bebidaAEditar.fechaCreacion || bebidaAEditar.fechaActualizacion) && (
              <div className="text-[11px] text-on-surface-variant text-right px-1 pt-1 opacity-80">
                Última actualización:{' '}
                {new Date(
                  bebidaAEditar.fechaActualizacion || bebidaAEditar.fechaCreacion || ''
                ).toLocaleDateString('es-AR', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </div>
            )}
          </div>

          {/* Footer de Ficha Técnica con todas las acciones */}
          <div className="border-t border-outline pt-4 mt-2 space-y-2.5">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsModoLectura(false)}
                className="col-span-2 sm:flex-1 px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary-hover text-on-primary rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span>✏️</span>
                <span>Editar Bebida</span>
              </button>
              {onToggleArchivar && (
                <button
                  type="button"
                  disabled={guardandoAccion}
                  onClick={() =>
                    void ejecutarAccionRapida(() => onToggleArchivar(bebidaAEditar))
                  }
                  className="px-3.5 py-2 text-xs font-medium text-on-surface bg-surface-container-high hover:bg-surface border border-outline rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {bebidaAEditar.archivada ? 'Desarchivar' : 'Archivar'}
                </button>
              )}
              {onEliminar && (
                <button
                  type="button"
                  disabled={guardandoAccion}
                  onClick={() => onEliminar(bebidaAEditar)}
                  className="px-3.5 py-2 text-xs font-medium text-status-rose bg-surface border border-status-rose/40 hover:bg-status-rose/10 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Eliminar
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface bg-surface hover:bg-surface-container-high border border-outline rounded-xl transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const usarContenedorPanel = Boolean(modoInicialLectura && esEdicion);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bebida-form-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className={
        usarContenedorPanel
          ? 'fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end p-0 bg-on-surface/50 backdrop-blur-xs'
          : 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150'
      }
    >
      <div
        className={
          usarContenedorPanel
            ? 'w-full sm:max-w-md bg-surface-container border-t sm:border-t-0 sm:border-l border-outline rounded-t-3xl sm:rounded-t-none sm:rounded-l-3xl shadow-2xl p-5 sm:p-6 text-on-surface flex flex-col gap-5 max-h-[92vh] sm:max-h-full sm:h-full overflow-y-auto'
            : 'w-full max-w-lg bg-surface-container border border-outline rounded-2xl shadow-xl p-6 text-on-surface my-8 flex flex-col gap-5 max-h-[90vh] overflow-y-auto'
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del Modal */}
        <div className="flex items-center justify-between border-b border-outline pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🍾</span>
            <h2 id="bebida-form-title" className="text-lg font-bold text-on-surface">
              {esEdicion ? 'Editar Bebida' : 'Agregar Nueva Bebida'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {modoInicialLectura && esEdicion && (
              <button
                type="button"
                onClick={() => setIsModoLectura(true)}
                className="text-xs font-medium text-on-surface-variant hover:text-on-surface px-2.5 py-1 rounded-lg border border-outline hover:bg-surface-container-high transition-colors cursor-pointer flex items-center gap-1"
                title="Volver a la ficha técnica en modo lectura"
              >
                <span>←</span>
                <span>Ficha</span>
              </button>
            )}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={handleFileInputChange}
              aria-label="Cargar foto de botella"
            />
            {!fotoPreview && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzingPhoto}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-secondary/15 text-secondary border border-secondary/30 hover:bg-secondary/25 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                title={
                  esEdicion
                    ? 'Subir o cambiar la fotografía de esta botella'
                    : 'Capturar o subir foto de referencia (con reconocimiento IA si hay API Key)'
                }
              >
                <span>📸</span>
                <span>{esEdicion ? 'Subir foto' : 'Autocompletar con Foto'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer"
              aria-label="Cerrar modal"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Panel de Foto y Estado de Reconocimiento IA / Errores de Archivo */}
        {(fotoPreview || aiError || aiSuccessMessage || isAnalyzingPhoto) && (
          <div className="flex items-start gap-3 p-3 bg-surface rounded-xl border border-outline animate-in fade-in duration-150">
            {fotoPreview && (
              <div className="relative shrink-0">
                {!fotoLoadError ? (
                  <img
                    src={fotoPreview}
                    alt="Foto de la botella tomada"
                    onError={() => setFotoLoadError(true)}
                    className="w-16 h-20 object-cover rounded-lg border border-outline shadow-xs bg-surface-container-high"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-16 h-20 rounded-lg border border-outline bg-surface-container-high flex items-center justify-center text-2xl opacity-60"
                  >
                    🍾
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-on-surface flex items-center gap-1">
                  <span>📸</span> Foto de Referencia
                </span>
                {isAnalyzingPhoto && (
                  <span className="text-[11px] text-primary animate-pulse font-medium">
                    Analizando con Gemini...
                  </span>
                )}
                {fotoPreview && !isAnalyzingPhoto && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-container-high hover:bg-surface text-primary border border-outline cursor-pointer"
                    >
                      Cambiar foto
                    </button>
                    <button
                      type="button"
                      onClick={handleQuitarFoto}
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-status-rose/10 hover:bg-status-rose/20 text-status-rose border border-status-rose/30 cursor-pointer"
                      aria-label="Quitar foto"
                    >
                      Quitar foto
                    </button>
                  </div>
                )}
              </div>

              {isAnalyzingPhoto && (
                <div className="flex items-center gap-2 text-on-surface-variant text-[11px] py-1">
                  <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span>Extrayendo marca, graduación y buscando precios de mercado...</span>
                </div>
              )}

              {aiSuccessMessage && !isAnalyzingPhoto && (
                <div className="p-2 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-[11px] font-medium flex items-start gap-1.5">
                  <span>✨</span>
                  <span>{aiSuccessMessage}</span>
                </div>
              )}

              {aiError && !isAnalyzingPhoto && (
                <div
                  role="alert"
                  className="p-2 rounded-lg bg-status-rose/10 border border-status-rose/30 text-status-rose text-[11px] font-medium flex flex-col gap-1"
                >
                  <div className="flex items-start gap-1">
                    <span>⚠️</span>
                    <span>{aiError}</span>
                  </div>
                  {aiError.includes('Gemini API Key') && onAbrirConfiguracionIa && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onAbrirConfiguracionIa();
                      }}
                      className="text-primary hover:underline text-left font-semibold text-[11px] mt-0.5 cursor-pointer"
                    >
                      Configurar API Key ahora ↗
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {errores.general && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-status-rose/10 border border-status-rose/30 text-status-rose text-xs flex flex-col gap-2"
          >
            <span>{errores.general}</span>
            {quotaErrorPending && (
              <button
                type="button"
                onClick={handleGuardarSinFoto}
                disabled={isSubmitting}
                className="self-start px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary hover:bg-primary-hover text-on-primary transition-colors cursor-pointer disabled:opacity-50"
              >
                Guardar sin foto
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {/* Nombre y Marca */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="nombre" className="block text-xs font-medium text-on-surface-variant mb-1">
                Nombre de la Bebida *
              </label>
              <input
                id="nombre"
                name="nombre"
                type="text"
                placeholder="Ej. London Dry, Black Label"
                value={formData.nombre}
                onChange={(e) => handleChange('nombre', e.target.value)}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.nombre ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.nombre && (
                <p className="text-status-rose text-xs mt-1">{errores.nombre}</p>
              )}
            </div>

            <div>
              <label htmlFor="marca" className="block text-xs font-medium text-on-surface-variant mb-1">
                Marca / Destilería *
              </label>
              <input
                id="marca"
                name="marca"
                type="text"
                placeholder="Ej. Bombay, Johnnie Walker"
                value={formData.marca}
                onChange={(e) => handleChange('marca', e.target.value)}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.marca ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.marca && (
                <p className="text-status-rose text-xs mt-1">{errores.marca}</p>
              )}
            </div>
          </div>

          {/* Categoría y Subcategoría */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="categoria" className="block text-xs font-medium text-on-surface-variant mb-1">
                Categoría *
              </label>
              <select
                id="categoria"
                name="categoria"
                value={formData.categoria}
                onChange={(e) => handleCategoriaChange(e.target.value as CategoriaBebida)}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.categoria ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              >
                {opcionesCategorias.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
              {errores.categoria && (
                <p className="text-status-rose text-xs mt-1">{errores.categoria}</p>
              )}
            </div>

            <div>
              <label htmlFor="subcategoria" className="block text-xs font-medium text-on-surface-variant mb-1">
                Subcategoría (Opcional)
              </label>
              <select
                id="subcategoria"
                name="subcategoria"
                value={formData.subcategoria || ''}
                onChange={(e) => handleChange('subcategoria', e.target.value || undefined)}
                disabled={subcategoriasDisponibles.length === 0}
                className="w-full px-3 py-2 bg-surface border border-outline rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="">Sin subcategoría</option>
                {subcategoriasDisponibles.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
              {errores.subcategoria && (
                <p className="text-status-rose text-xs mt-1">{errores.subcategoria}</p>
              )}
            </div>
          </div>

          {/* Favorito y Calificación */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-3 rounded-xl bg-surface border border-outline">
            <label className="flex items-center gap-2 text-sm text-on-surface cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.esFavorito}
                onChange={(e) => handleChange('esFavorito', e.target.checked)}
                className="w-4 h-4 rounded text-primary bg-surface border-outline focus:ring-primary"
              />
              <span>♥ Marcar como Favorito</span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-on-surface-variant">Calificación:</span>
              <StarRating
                rating={formData.rating}
                onChange={(nuevoRating) => {
                  ratingTocadoManualmenteRef.current = true;
                  handleChange('rating', nuevoRating);
                }}
                size="md"
                showValue
                label="Calificación de la bebida"
                testIdPrefix="form-rating-bebida"
              />
            </div>
          </div>
          {errores.rating && (
            <p className="text-status-rose text-xs -mt-2">{errores.rating}</p>
          )}

          {/* Volúmenes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-surface border border-outline">
            <div>
              <label htmlFor="volumenTotalMl" className="block text-xs font-medium text-on-surface-variant mb-1">
                Capacidad Total (ml) *
              </label>
              <input
                id="volumenTotalMl"
                name="volumenTotalMl"
                type="number"
                min="1"
                step="25"
                placeholder="750"
                value={formData.volumenTotalMl || ''}
                onChange={(e) => handleChange('volumenTotalMl', parseFloat(e.target.value) || 0)}
                className={`w-full px-3 py-2 bg-surface-container border rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.volumenTotalMl ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.volumenTotalMl && (
                <p className="text-status-rose text-xs mt-1">{errores.volumenTotalMl}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="volumenRestanteMl" className="block text-xs font-medium text-on-surface-variant">
                  Volumen Restante (ml) *
                </label>
                <button
                  type="button"
                  onClick={handleLlenar100}
                  className="text-[11px] text-primary hover:underline cursor-pointer"
                >
                  Lleno 100%
                </button>
              </div>
              <input
                id="volumenRestanteMl"
                name="volumenRestanteMl"
                type="number"
                min="0"
                step="25"
                placeholder="750"
                value={formData.volumenRestanteMl !== undefined ? formData.volumenRestanteMl : ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                  handleChange('volumenRestanteMl', val);
                }}
                className={`w-full px-3 py-2 bg-surface-container border rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.volumenRestanteMl ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.volumenRestanteMl && (
                <p className="text-status-rose text-xs mt-1">{errores.volumenRestanteMl}</p>
              )}
            </div>
          </div>

          {/* Graduación, Precio, Stock Mínimo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="graduacionAlcoholica" className="block text-xs font-medium text-on-surface-variant mb-1">
                Graduación (% ABV)
              </label>
              <input
                id="graduacionAlcoholica"
                name="graduacionAlcoholica"
                type="number"
                min="0"
                max="100"
                step="0.5"
                placeholder="Ej. 40"
                value={formData.graduacionAlcoholica ?? ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                  handleChange('graduacionAlcoholica', val);
                }}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.graduacionAlcoholica ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.graduacionAlcoholica && (
                <p className="text-status-rose text-xs mt-1">{errores.graduacionAlcoholica}</p>
              )}
            </div>

            <div>
              <label htmlFor="precioEstimado" className="block text-xs font-medium text-on-surface-variant mb-1">
                Precio Est. ($)
              </label>
              <input
                id="precioEstimado"
                name="precioEstimado"
                type="number"
                min="0"
                step="100"
                placeholder="Ej. 18000"
                value={formData.precioEstimado ?? ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                  handleChange('precioEstimado', val);
                }}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.precioEstimado ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.precioEstimado && (
                <p className="text-status-rose text-xs mt-1">{errores.precioEstimado}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="stockMinimoPct" className="block text-xs font-medium text-on-surface-variant">
                  Alerta Bajo (%)
                </label>
                {formData.stockMinimoMl !== undefined && (
                  <span className="text-[10px] text-on-surface-variant tabular-nums">
                    = {formData.stockMinimoMl} ml
                  </span>
                )}
              </div>
              <input
                id="stockMinimoPct"
                name="stockMinimoPct"
                type="number"
                min="0"
                max="100"
                step="5"
                placeholder="Ej. 20"
                value={
                  formData.stockMinimoMl !== undefined && formData.volumenTotalMl > 0
                    ? Math.round((formData.stockMinimoMl / formData.volumenTotalMl) * 100)
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value === '') {
                    handleChange('stockMinimoMl', undefined);
                    return;
                  }
                  const pct = Math.min(100, Math.max(0, parseFloat(e.target.value)));
                  const ml =
                    formData.volumenTotalMl > 0
                      ? Math.round((formData.volumenTotalMl * pct) / 100)
                      : 0;
                  handleChange('stockMinimoMl', ml);
                }}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                  errores.stockMinimoMl ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
                }`}
              />
              {errores.stockMinimoMl && (
                <p className="text-status-rose text-xs mt-1">{errores.stockMinimoMl}</p>
              )}
            </div>
          </div>

          {/* Notas de cata / Descripción (máx. 500 caracteres) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="notas" className="block text-xs font-medium text-on-surface-variant">
                Notas de cata / Descripción (opcional)
              </label>
              <span className="text-[10px] text-on-surface-variant">
                {(formData.notas || '').length} / 500
              </span>
            </div>
            <textarea
              id="notas"
              name="notas"
              rows={2}
              maxLength={500}
              placeholder="Ej. Notas cítricas y enebro marcado. Ideal para Gin Tonic con piel de pomelo."
              value={formData.notas ?? ''}
              onChange={(e) => handleChange('notas', e.target.value)}
              className={`w-full px-3 py-2 bg-surface border rounded-xl text-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary transition-colors resize-none ${
                errores.notas ? 'border-status-rose ring-1 ring-status-rose' : 'border-outline'
              }`}
            />
            {errores.notas && (
              <p className="text-status-rose text-xs mt-1">{errores.notas}</p>
            )}
          </div>

          {/* Decisión de Recompra y Archivado */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Selector de Recompra */}
            <div>
              <label htmlFor="recomprar" className="block text-xs font-medium text-on-surface-variant mb-1">
                ¿Volverías a comprar?
              </label>
              <select
                id="recomprar"
                name="recomprar"
                value={
                  formData.recomprar === true
                    ? 'si'
                    : formData.recomprar === false
                    ? 'no'
                    : 'sin_definir'
                }
                onChange={(e) => {
                  const val = e.target.value;
                  handleChange(
                    'recomprar',
                    val === 'si' ? true : val === 'no' ? false : undefined
                  );
                }}
                className="w-full px-3 py-2 bg-surface border border-outline rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary transition-colors cursor-pointer"
              >
                <option value="sin_definir">Sin definir (No suma a reposición)</option>
                <option value="si">✅ Sí, volvería a comprar (Incluir en reposición)</option>
                <option value="no">❌ No volver a comprar</option>
              </select>
            </div>

            {/* Checkbox de Archivado */}
            <div className="flex items-center">
              <label className="flex items-center gap-2.5 p-2 rounded-xl bg-surface border border-outline cursor-pointer w-full hover:bg-surface-container-high transition-colors">
                <input
                  type="checkbox"
                  id="archivada"
                  name="archivada"
                  checked={formData.archivada ?? false}
                  onChange={(e) => handleChange('archivada', e.target.checked)}
                  className="w-4 h-4 rounded text-primary focus:ring-primary border-outline cursor-pointer"
                />
                <div>
                  <span className="text-xs font-semibold text-on-surface block">
                    Archivar botella 📦
                  </span>
                  <span className="text-[10px] text-on-surface-variant block">
                    Excluir de despensa activa, recetario y valor total
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Botones de acción */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-outline mt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-on-surface bg-surface-container-high hover:bg-surface border border-outline rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isAnalyzingPhoto}
              className="px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-primary hover:bg-primary-hover text-on-primary shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : esEdicion ? 'Guardar Cambios' : 'Crear Bebida'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
