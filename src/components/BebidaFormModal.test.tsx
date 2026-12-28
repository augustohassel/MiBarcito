import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BebidaFormModal } from './BebidaFormModal';
import { Bebida } from '../domain/models/bebida';
import * as geminiService from '../domain/services/gemini-botella.service';
import * as aiConfig from '../infrastructure/ai/ai-config';

describe('BebidaFormModal Component', () => {
  const bebidaEjemplo: Bebida = {
    id: 'b-1',
    nombre: 'Aperol Spritz Base',
    marca: 'Campari Group',
    categoria: 'aperitivo_bitter',
    volumenTotalMl: 750,
    volumenRestanteMl: 400,
    graduacionAlcoholica: 11,
    precioEstimado: 12000,
    stockMinimoMl: 200,
    esFavorito: true,
    fechaCreacion: '2026-11-03T00:00:00Z',
    fechaActualizacion: '2026-11-03T00:00:00Z',
  };

  it('no renderiza nada cuando isOpen es false', () => {
    const { container } = render(
      <BebidaFormModal isOpen={false} onSave={vi.fn()} onClose={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('caso de falla / borde: bloquea envío y resalta campos cuando hay errores de validación', async () => {
    const onSave = vi.fn();
    render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />);

    // Dejar campos vacíos o incoherentes
    const inputNombre = screen.getByLabelText(/Nombre de la Bebida/i);
    fireEvent.change(inputNombre, { target: { value: '' } });

    const inputVolTotal = screen.getByLabelText(/Capacidad Total/i);
    fireEvent.change(inputVolTotal, { target: { value: '500' } });

    const inputVolRestante = screen.getByLabelText(/Volumen Restante/i);
    fireEvent.change(inputVolRestante, { target: { value: '800' } }); // Incoherente: 800 > 500

    const btnSubmit = screen.getByRole('button', { name: /Crear Bebida/i });
    fireEvent.click(btnSubmit);

    await waitFor(() => {
      expect(screen.getByText('El nombre de la bebida es obligatorio')).toBeInTheDocument();
      expect(screen.getByText('La marca es obligatoria')).toBeInTheDocument();
      expect(
        screen.getByText('El volumen restante no puede superar el volumen total')
      ).toBeInTheDocument();
    });

    expect(onSave).not.toHaveBeenCalled();
  });

  it('permite enviar datos válidos en modo creación', async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
      target: { value: 'Vodka Absolut' },
    });
    fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
      target: { value: 'Absolut' },
    });
    fireEvent.change(screen.getByLabelText(/^Categoría/i), {
      target: { value: 'destilado' },
    });
    fireEvent.change(screen.getByLabelText(/Capacidad Total/i), {
      target: { value: '700' },
    });
    fireEvent.change(screen.getByLabelText(/Volumen Restante/i), {
      target: { value: '700' },
    });
    fireEvent.change(screen.getByLabelText(/Graduación/i), {
      target: { value: '40' },
    });
    fireEvent.click(screen.getByLabelText(/Marcar como Favorito/i));

    fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        nombre: 'Vodka Absolut',
        marca: 'Absolut',
        categoria: 'destilado',
        subcategoria: undefined,
        volumenTotalMl: 700,
        volumenRestanteMl: 700,
        graduacionAlcoholica: 40,
        precioEstimado: undefined,
        stockMinimoMl: 150,
        esFavorito: true,
        rating: undefined,
        notas: undefined,
        foto: undefined,
        archivada: undefined,
        recomprar: undefined,
      });
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('permite seleccionar una subcategoría coherente y la envía al guardar', async () => {
    const onSave = vi.fn();
    render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
      target: { value: 'Tanqueray London Dry' },
    });
    fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
      target: { value: 'Tanqueray' },
    });
    fireEvent.change(screen.getByLabelText(/^Categoría/i), {
      target: { value: 'destilado' },
    });

    const selectSubcategoria = screen.getByLabelText(/Subcategoría/i);
    fireEvent.change(selectSubcategoria, { target: { value: 'Gin' } });

    fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Tanqueray London Dry',
          categoria: 'destilado',
          subcategoria: 'Gin',
        })
      );
    });
  });

  it('caso de borde / regla de integridad: reiniciar subcategoría al cambiar categoría padre', async () => {
    render(<BebidaFormModal isOpen={true} onSave={vi.fn()} onClose={vi.fn()} />);

    // Seleccionar categoría Destilado y subcategoría Gin
    fireEvent.change(screen.getByLabelText(/^Categoría/i), {
      target: { value: 'destilado' },
    });
    const selectSubcat = screen.getByLabelText(/Subcategoría/i) as HTMLSelectElement;
    fireEvent.change(selectSubcat, { target: { value: 'Gin' } });
    expect(selectSubcat.value).toBe('Gin');

    // Cambiar categoría padre a Vino
    fireEvent.change(screen.getByLabelText(/^Categoría/i), {
      target: { value: 'vino' },
    });

    // Subcategoría debe haberse reseteado a vacía
    expect(selectSubcat.value).toBe('');
  });

  it('carga datos existentes en modo edición y permite guardar cambios', async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <BebidaFormModal
        isOpen={true}
        bebidaAEditar={bebidaEjemplo}
        onSave={onSave}
        onClose={onClose}
      />
    );

    expect(screen.getByDisplayValue('Aperol Spritz Base')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Campari Group')).toBeInTheDocument();

    const inputNombre = screen.getByLabelText(/Nombre de la Bebida/i);
    fireEvent.change(inputNombre, { target: { value: 'Aperol Clásico' } });

    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'b-1',
          nombre: 'Aperol Clásico',
          marca: 'Campari Group',
          esFavorito: true,
        })
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('Ficha Técnica en Modo Lectura', () => {
    it('renderiza la ficha técnica en modo lectura sin campos editables', () => {
      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={bebidaEjemplo}
          modoInicialLectura={true}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      // Cabecera de Ficha Técnica
      expect(screen.getByText('Ficha Técnica')).toBeInTheDocument();
      expect(screen.getByText('Modo Lectura')).toBeInTheDocument();

      // Datos en modo lectura
      expect(screen.getByText('Aperol Spritz Base')).toBeInTheDocument();
      expect(screen.getByText('Campari Group')).toBeInTheDocument();
      expect(screen.getByText(/400 \/ 750 ml \(53%\)/i)).toBeInTheDocument();
      expect(screen.getByText('11% ABV')).toBeInTheDocument();
      expect(screen.getByText('$12.000')).toBeInTheDocument();
      expect(screen.getByText('♥ Favorito')).toBeInTheDocument();

      // No debe haber botones de guardar ni inputs de formulario activos
      expect(screen.queryByRole('button', { name: /Guardar Cambios/i })).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Nombre de la Bebida/i)).not.toBeInTheDocument();
    });

    it('permite alternar de modo lectura a modo edición directamente mediante el botón Editar Bebida', () => {
      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={bebidaEjemplo}
          modoInicialLectura={true}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      // Click en "Editar Bebida"
      const btnEditar = screen.getByRole('button', { name: /Editar Bebida/i });
      fireEvent.click(btnEditar);

      // Ahora debe mostrar el formulario editable
      expect(screen.getByText('Editar Bebida')).toBeInTheDocument();
      expect(screen.getByLabelText(/Nombre de la Bebida/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Guardar Cambios/i })).toBeInTheDocument();

      // Botón para volver a la Ficha Técnica
      const btnVolverFicha = screen.getByRole('button', { name: /Ficha/i });
      fireEvent.click(btnVolverFicha);

      // Vuelve a Ficha Técnica
      expect(screen.getByText('Ficha Técnica')).toBeInTheDocument();
    });

    it('caso borde: si la subcategoría guardada ya no existe en la categoría, se limpia de forma transparente', () => {
      const bebidaConSubcatObsoleta: Bebida = {
        ...bebidaEjemplo,
        subcategoria: 'SubcatInexistente',
      };

      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={bebidaConSubcatObsoleta}
          modoInicialLectura={false}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      const selectSubcat = screen.getByLabelText(/Subcategoría/i) as HTMLSelectElement;
      expect(selectSubcat.value).toBe('');
    });
  });

  describe('Carga Asistida por IA Multimodal (Issue #6)', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('alerta amigablemente si el usuario intenta autocompletar sin API Key configurada', async () => {
      vi.spyOn(aiConfig, 'hasGeminiApiKey').mockReturnValue(false);
      const onAbrirConfig = vi.fn();

      render(
        <BebidaFormModal
          isOpen={true}
          onSave={vi.fn()}
          onClose={vi.fn()}
          onAbrirConfiguracionIa={onAbrirConfig}
        />
      );

      const fileInput = screen.getByLabelText(/Cargar foto de botella/i);
      const fakeFile = new File(['image-data'], 'botella.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInput, { target: { files: [fakeFile] } });

      await waitFor(() => {
        expect(
          screen.getByText(/Para el reconocimiento automático con IA, es necesario configurar una Gemini API Key/i)
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Configurar API Key ahora/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Configurar API Key ahora/i }));
      expect(onAbrirConfig).toHaveBeenCalled();
    });

    it('autocompleta los campos desde la foto y permite revisión humana antes de guardar', async () => {
      vi.spyOn(aiConfig, 'hasGeminiApiKey').mockReturnValue(true);
      vi.spyOn(geminiService, 'analizarFotoBotella').mockResolvedValue({
        exito: true,
        datos: {
          nombre: 'Tanqueray London Dry Gin',
          marca: 'Tanqueray',
          categoriaSugerida: 'Destilado',
          subcategoriaSugerida: 'Gin',
          graduacionAlcoholica: 47.3,
          precioEstimado: 28000,
          volumenTotalMl: 750,
        },
        fuentePrecios: 'Google Search',
      });

      const onSave = vi.fn();
      render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />);

      const fileInput = screen.getByLabelText(/Cargar foto de botella/i);
      const fakeFile = new File(['image-data'], 'tanqueray.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInput, { target: { files: [fakeFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue('Tanqueray London Dry Gin')).toBeInTheDocument();
        expect(screen.getByDisplayValue('Tanqueray')).toBeInTheDocument();
        expect(screen.getByDisplayValue('47.3')).toBeInTheDocument();
        expect(screen.getByDisplayValue('28000')).toBeInTheDocument();
        expect(screen.getByRole('combobox', { name: /Subcategoría/i })).toHaveValue('Gin');
        expect(screen.getByText(/¡Botella reconocida con éxito!/i)).toBeInTheDocument();
        expect(screen.getByText(/precio de mercado sugerido vía Google Search/i)).toBeInTheDocument();
      });

      // Verificación humana: el usuario corrige el nombre y el precio antes de guardar
      const inputNombre = screen.getByLabelText(/Nombre de la Bebida/i);
      fireEvent.change(inputNombre, { target: { value: 'Tanqueray Rangpur' } });

      const inputPrecio = screen.getByLabelText(/Precio Est/i);
      fireEvent.change(inputPrecio, { target: { value: '31000' } });

      fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(
          expect.objectContaining({
            nombre: 'Tanqueray Rangpur',
            marca: 'Tanqueray',
            graduacionAlcoholica: 47.3,
            precioEstimado: 31000,
            volumenTotalMl: 750,
          })
        );
      });
    });

    it('caso de falla / borde: ante foto borrosa o ilegible no bloquea la interfaz y mantiene la miniatura para carga manual', async () => {
      vi.spyOn(aiConfig, 'hasGeminiApiKey').mockReturnValue(true);
      vi.spyOn(geminiService, 'analizarFotoBotella').mockResolvedValue({
        exito: false,
        error: 'No pudimos reconocer la etiqueta con claridad en la fotografía.',
        codigoError: 'IMAGEN_ILEGIBLE',
      });

      const onSave = vi.fn();
      render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />);

      const fileInput = screen.getByLabelText(/Cargar foto de botella/i);
      const fakeFile = new File(['image-data'], 'borrosa.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInput, { target: { files: [fakeFile] } });

      await waitFor(() => {
        // Muestra la foto de referencia
        expect(screen.getByAltText('Foto de la botella tomada')).toBeInTheDocument();
        // Muestra el mensaje no bloqueante
        expect(
          screen.getByText('No pudimos reconocer la etiqueta con claridad en la fotografía.')
        ).toBeInTheDocument();
      });

      // El usuario puede transcribir manualmente los datos usando la foto como referencia
      fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
        target: { value: 'Whisky Jameson' },
      });
      fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
        target: { value: 'Jameson' },
      });
      fireEvent.change(screen.getByLabelText(/Capacidad Total/i), {
        target: { value: '1000' },
      });
      fireEvent.change(screen.getByLabelText(/Volumen Restante/i), {
        target: { value: '1000' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(
          expect.objectContaining({
            nombre: 'Whisky Jameson',
            marca: 'Jameson',
            volumenTotalMl: 1000,
            volumenRestanteMl: 1000,
          })
        );
      });
    });

    it('permite cargar notas, estado de recompra y archivar botella (#53)', async () => {
      const onSave = vi.fn();
      render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />);

      fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
        target: { value: 'Vermut Di Torino' },
      });
      fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
        target: { value: 'Cocchi' },
      });
      fireEvent.change(screen.getByLabelText(/^Categoría/i), {
        target: { value: 'aperitivo_bitter' },
      });

      // Notas
      fireEvent.change(screen.getByLabelText(/Notas de cata/i), {
        target: { value: 'Notas herbales complejas, ruibarbo y cacao.' },
      });

      // Recompra
      fireEvent.change(screen.getByLabelText(/¿Volverías a comprar\?/i), {
        target: { value: 'si' },
      });

      // Archivar
      fireEvent.click(screen.getByLabelText(/Archivar botella/i));

      fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(
          expect.objectContaining({
            nombre: 'Vermut Di Torino',
            notas: 'Notas herbales complejas, ruibarbo y cacao.',
            recomprar: true,
            archivada: true,
          })
        );
      });
    });

    it('exhibe notas, recompra y estado archivado en modo ficha técnica (#53)', () => {
      const bebidaCompleta: Bebida = {
        ...bebidaEjemplo,
        notas: 'Excelente para Manhattan y Negroni.',
        recomprar: true,
        archivada: true,
      };

      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={bebidaCompleta}
          modoInicialLectura={true}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      expect(screen.getByText(/Excelente para Manhattan y Negroni\./i)).toBeInTheDocument();
      expect(screen.getByText(/Sí, volvería a comprar/i)).toBeInTheDocument();
      expect(screen.getByText(/Archivada en historial/i)).toBeInTheDocument();
    });

    it('muestra la calificación en solo lectura dentro de la ficha técnica', () => {
      const bebidaCalificada: Bebida = {
        ...bebidaEjemplo,
        rating: 4,
      };

      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={bebidaCalificada}
          modoInicialLectura={true}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      expect(screen.getByTestId('ficha-rating-readonly')).toHaveTextContent('★★★★☆');
    });
  });

  describe('Calificación por Estrellas e Herencia entre Botellas Hermanas', () => {
    it('permite seleccionar y limpiar calificación manualmente al crear o editar', async () => {
      const onSave = vi.fn();
      const { rerender } = render(
        <BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />
      );

      fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
        target: { value: 'Dry Gin' },
      });
      fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
        target: { value: 'Beefeater' },
      });
      fireEvent.click(screen.getByTestId('form-rating-bebida-star-4'));
      fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rating: 4 }));
      });

      onSave.mockClear();
      rerender(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={{ ...bebidaEjemplo, rating: 4 }}
          onSave={onSave}
          onClose={vi.fn()}
        />
      );

      fireEvent.click(screen.getByTestId('form-rating-bebida-star-4'));
      fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rating: undefined }));
      });
    });

    it('hereda automáticamente el rating de una botella existente con la misma marca y nombre y respeta anulación manual', async () => {
      const onSave = vi.fn();
      const existentes: Bebida[] = [
        {
          ...bebidaEjemplo,
          id: 'hermana-archivada',
          nombre: 'Aperitivo Bitter',
          marca: 'Campari',
          archivada: true,
          rating: 4,
        },
      ];

      render(
        <BebidaFormModal
          isOpen={true}
          bebidasExistentes={existentes}
          onSave={onSave}
          onClose={vi.fn()}
        />
      );

      fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
        target: { value: '  aperitivo   bitter ' },
      });
      fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
        target: { value: ' CAMPARI ' },
      });

      expect(screen.getByTestId('form-rating-bebida-star-4')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByTestId('form-rating-bebida-star-5')).toHaveAttribute(
        'aria-pressed',
        'false'
      );

      // Si el usuario selecciona otra calificación manualmente, prevalece frente a cambios posteriores
      fireEvent.click(screen.getByTestId('form-rating-bebida-star-5'));
      fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
        target: { value: 'Aperitivo Bitter' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rating: 5 }));
      });
    });

    it('hereda rating al autocompletar mediante IA por foto y respeta calificación elegida manualmente en vuelo', async () => {
      vi.spyOn(aiConfig, 'hasGeminiApiKey').mockReturnValue(true);

      let resolverAnalisis!: (
        val: Awaited<ReturnType<typeof geminiService.analizarFotoBotella>>
      ) => void;
      vi.spyOn(geminiService, 'analizarFotoBotella').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolverAnalisis = resolve;
          })
      );

      const existentes: Bebida[] = [
        {
          ...bebidaEjemplo,
          id: 'gin-hermano',
          nombre: 'Tanqueray London Dry Gin',
          marca: 'Tanqueray',
          rating: 4,
        },
      ];

      // 1. Herencia automática tras autocompletado IA sin intervención manual previa
      const { unmount } = render(
        <BebidaFormModal
          isOpen={true}
          bebidasExistentes={existentes}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      const fileInput1 = screen.getByLabelText(/Cargar foto de botella/i);
      fireEvent.change(fileInput1, {
        target: { files: [new File(['img'], 'tanq1.jpg', { type: 'image/jpeg' })] },
      });

      await waitFor(() => {
        expect(resolverAnalisis).toBeTypeOf('function');
      });

      resolverAnalisis({
        exito: true,
        datos: {
          nombre: 'Tanqueray London Dry Gin',
          marca: 'Tanqueray',
          categoriaSugerida: 'Destilado',
        },
      });

      await waitFor(() => {
        expect(screen.getByDisplayValue('Tanqueray London Dry Gin')).toBeInTheDocument();
        expect(screen.getByTestId('form-rating-bebida-star-4')).toHaveAttribute(
          'aria-pressed',
          'true'
        );
      });
      unmount();

      // 2. Si el usuario elige manualmente 5 estrellas mientras la IA analiza, no se sobrescribe con el 4 heredado
      let resolverAnalisisConOverride!: (
        val: Awaited<ReturnType<typeof geminiService.analizarFotoBotella>>
      ) => void;
      vi.spyOn(geminiService, 'analizarFotoBotella').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolverAnalisisConOverride = resolve;
          })
      );

      render(
        <BebidaFormModal
          isOpen={true}
          bebidasExistentes={existentes}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      const fileInput2 = screen.getByLabelText(/Cargar foto de botella/i);
      fireEvent.change(fileInput2, {
        target: { files: [new File(['img'], 'tanq2.jpg', { type: 'image/jpeg' })] },
      });

      await waitFor(() => {
        expect(resolverAnalisisConOverride).toBeTypeOf('function');
      });

      fireEvent.click(screen.getByTestId('form-rating-bebida-star-5'));
      expect(screen.getByTestId('form-rating-bebida-star-5')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      resolverAnalisisConOverride({
        exito: true,
        datos: {
          nombre: 'Tanqueray London Dry Gin',
          marca: 'Tanqueray',
          categoriaSugerida: 'Destilado',
        },
      });

      await waitFor(() => {
        expect(screen.getByDisplayValue('Tanqueray London Dry Gin')).toBeInTheDocument();
        expect(screen.getByTestId('form-rating-bebida-star-5')).toHaveAttribute(
          'aria-pressed',
          'true'
        );
      });

      vi.restoreAllMocks();
    });
  });

  describe('Persistencia y Edición de Fotografías (Issue #27)', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('preserva la foto en alta manual sin Gemini API Key y permite guardarla', async () => {
      vi.spyOn(aiConfig, 'hasGeminiApiKey').mockReturnValue(false);
      const onSave = vi.fn();

      render(<BebidaFormModal isOpen={true} onSave={onSave} onClose={vi.fn()} />);

      const fileInput = screen.getByLabelText(/Cargar foto de botella/i);
      fireEvent.change(fileInput, {
        target: { files: [new File(['img-bytes'], 'gin.jpg', { type: 'image/jpeg' })] },
      });

      await waitFor(() => {
        expect(screen.getByAltText('Foto de la botella tomada')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
        target: { value: 'Gin Mare' },
      });
      fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
        target: { value: 'Gin Mare' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(
          expect.objectContaining({
            nombre: 'Gin Mare',
            foto: expect.stringMatching(/^data:image\/jpeg;base64,/),
          })
        );
      });
    });

    it('permite ver, cambiar y quitar la foto en modo edición sin disparar Gemini IA', async () => {
      const spyAnalizar = vi.spyOn(geminiService, 'analizarFotoBotella');
      vi.spyOn(aiConfig, 'hasGeminiApiKey').mockReturnValue(true);
      const onSave = vi.fn();
      const fotoInicial = 'data:image/jpeg;base64,AAAA';

      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={{ ...bebidaEjemplo, foto: fotoInicial }}
          onSave={onSave}
          onClose={vi.fn()}
        />
      );

      // Muestra la foto actual
      const img = screen.getByAltText('Foto de la botella tomada');
      expect(img).toHaveAttribute('src', fotoInicial);

      // Reemplaza la foto sin llamar a Gemini
      const fileInput = screen.getByLabelText(/Cargar foto de botella/i);
      fireEvent.change(fileInput, {
        target: { files: [new File(['nueva-img'], 'nueva.png', { type: 'image/png' })] },
      });

      await waitFor(() => {
        expect(screen.getByAltText('Foto de la botella tomada').getAttribute('src')).toContain(
          'data:image/png;base64,'
        );
      });
      expect(spyAnalizar).not.toHaveBeenCalled();

      // Quita la foto y guarda
      fireEvent.click(screen.getByRole('button', { name: /Quitar foto/i }));
      expect(screen.queryByAltText('Foto de la botella tomada')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }));
      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ foto: undefined }));
      });
    });

    it('muestra error ante archivo incompatible sin foto previa y conserva la foto previa si existía', async () => {
      const fotoPrevia = 'data:image/jpeg;base64,PREVIA==';
      const { rerender } = render(
        <BebidaFormModal isOpen={true} onSave={vi.fn()} onClose={vi.fn()} />
      );

      // Sin foto previa: debe mostrar igualmente el mensaje de error
      fireEvent.change(screen.getByLabelText(/Cargar foto de botella/i), {
        target: { files: [new File(['hola'], 'nota.txt', { type: 'text/plain' })] },
      });

      await waitFor(() => {
        expect(
          screen.getByText('Formato de imagen no compatible. Usá JPEG, PNG o WebP.')
        ).toBeInTheDocument();
      });

      // Con foto previa: muestra error y mantiene la foto intacta
      rerender(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={{ ...bebidaEjemplo, foto: fotoPrevia }}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      fireEvent.change(screen.getByLabelText(/Cargar foto de botella/i), {
        target: { files: [new File(['GIF89a'], 'anim.gif', { type: 'image/gif' })] },
      });

      await waitFor(() => {
        expect(
          screen.getByText('Formato de imagen no compatible. Usá JPEG, PNG o WebP.')
        ).toBeInTheDocument();
        expect(screen.getByAltText('Foto de la botella tomada')).toHaveAttribute('src', fotoPrevia);
      });
    });

    it('maneja QuotaExceededError manteniendo el modal abierto y permitiendo guardar sin foto', async () => {
      const onSave = vi
        .fn()
        .mockRejectedValueOnce(new DOMException('Quota exceeded', 'QuotaExceededError'))
        .mockResolvedValueOnce(undefined);
      const onClose = vi.fn();

      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={{ ...bebidaEjemplo, foto: 'data:image/jpeg;base64,AAAA' }}
          onSave={onSave}
          onClose={onClose}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

      await waitFor(() => {
        expect(screen.getByText(/almacenamiento local está lleno/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Guardar sin foto/i })).toBeInTheDocument();
      });
      expect(onClose).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Guardar sin foto/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({
            nombre: 'Aperol Spritz Base',
            foto: undefined,
          })
        );
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('muestra la foto en modo Ficha Técnica cuando existe', () => {
      const foto = 'data:image/jpeg;base64,FICHA==';
      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={{ ...bebidaEjemplo, foto }}
          modoInicialLectura={true}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      );

      expect(screen.getByAltText('Botella de Aperol Spritz Base')).toHaveAttribute('src', foto);
    });
  });

  describe('Acciones integradas en Ficha Técnica (Issue #72)', () => {
    it('permite ajustar nivel, alternar favorito, calificar, archivar, eliminar y cerrar con Escape', async () => {
      const onToggleFavorito = vi.fn().mockResolvedValue(undefined);
      const onAjustarVolumen = vi.fn().mockResolvedValue(undefined);
      const onToggleArchivar = vi.fn().mockResolvedValue(undefined);
      const onEliminar = vi.fn();
      const onCambiarRating = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();

      render(
        <BebidaFormModal
          isOpen={true}
          bebidaAEditar={bebidaEjemplo}
          modoInicialLectura={true}
          onSave={vi.fn()}
          onClose={onClose}
          onToggleFavorito={onToggleFavorito}
          onAjustarVolumen={onAjustarVolumen}
          onToggleArchivar={onToggleArchivar}
          onEliminar={onEliminar}
          onCambiarRating={onCambiarRating}
        />
      );

      // Favorito
      fireEvent.click(screen.getByRole('button', { name: /favorit/i }));
      await waitFor(() => {
        expect(onToggleFavorito).toHaveBeenCalledWith(bebidaEjemplo);
      });

      // Rating
      fireEvent.click(screen.getByTestId('ficha-rating-star-4'));
      await waitFor(() => {
        expect(onCambiarRating).toHaveBeenCalledWith(bebidaEjemplo, 4);
      });

      // Ajustar nivel
      fireEvent.click(screen.getByRole('button', { name: /Ajustar nivel/i }));
      const slider = screen.getByLabelText(/Nuevo volumen restante/i);
      fireEvent.change(slider, { target: { value: '200' } });
      fireEvent.click(screen.getByRole('button', { name: /Aplicar/i }));
      await waitFor(() => {
        expect(onAjustarVolumen).toHaveBeenCalledWith(bebidaEjemplo, 200);
      });

      // Archivar
      fireEvent.click(screen.getByRole('button', { name: /^Archivar$/i }));
      await waitFor(() => {
        expect(onToggleArchivar).toHaveBeenCalledWith(bebidaEjemplo);
      });

      // Eliminar
      fireEvent.click(screen.getByRole('button', { name: /^Eliminar$/i }));
      expect(onEliminar).toHaveBeenCalledWith(bebidaEjemplo);

      // Cierre por Escape (esperar a que finalice la acción en vuelo)
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^Archivar$/i })).not.toBeDisabled();
      });
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);

      // Cierre por backdrop
      fireEvent.click(screen.getByRole('dialog'));
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });
});
