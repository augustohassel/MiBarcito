import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from './App';
import { InventoryProvider } from './context/InventoryContext';
import { InMemoryInventoryRepository } from './infrastructure/storage/in-memory-inventory-repository';
import { InMemoryCategoriaRepository } from './infrastructure/storage/in-memory-categoria-repository';
import { Bebida } from './domain/models/bebida';

describe('App Component - Gestión de Despensa e Inventario', () => {
  let mockRepo: InMemoryInventoryRepository;
  let mockCatRepo: InMemoryCategoriaRepository;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    mockRepo = new InMemoryInventoryRepository();
    mockCatRepo = new InMemoryCategoriaRepository();
  });

  it('renderiza la interfaz base de MiBarcito con métricas y controles iniciales', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    expect(screen.getByText('MiBarcito')).toBeInTheDocument();
    expect(screen.getAllByText(/Gestión de Despensa & Coctelería/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('PWA Ready')).toBeNull();

    await waitFor(() => {
      expect(screen.getByText(/Tu bar está vacío por ahora/i)).toBeInTheDocument();
    });
  });

  it('permite alternar entre Modo Claro y Modo Oscuro mediante el botón de la cabecera', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Inicia en modo claro por defecto
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    const btnTema = screen.getByRole('button', { name: /Cambiar a modo oscuro/i });
    expect(btnTema).toBeInTheDocument();

    // Alternar a modo oscuro
    act(() => {
      fireEvent.click(btnTema);
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: /Cambiar a modo claro/i })).toBeInTheDocument();

    // Alternar nuevamente a modo claro
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Cambiar a modo claro/i }));
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(screen.getByRole('button', { name: /Cambiar a modo oscuro/i })).toBeInTheDocument();
  });

  it('permite agregar una botella de prueba y actualizar las métricas', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    const btnAgregar = screen.getByRole('button', { name: /\+ Botella de Prueba/i });
    fireEvent.click(btnAgregar);

    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
      expect(screen.getByLabelText('Stock bajo')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica para verificar detalle completo (marca, alerta, volumen)
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText(/Bombay Sapphire/i)).toBeInTheDocument();
      expect(within(dialog).getByText('⚠️ Stock Bajo')).toBeInTheDocument();
      expect(within(dialog).getByText('250 / 750 ml (33%)')).toBeInTheDocument();
    });

    // El botón destructivo "Limpiar Despensa" ya no se expone en la cabecera (Issue #56)
    expect(screen.queryByRole('button', { name: /Limpiar Despensa/i })).not.toBeInTheDocument();
  });

  it('el botón "Limpiar Despensa" ya no aparece en la cabecera de la solapa Despensa incluso con botellas existentes (Issue #56)', async () => {
    const repoConBotellas = new InMemoryInventoryRepository([
      {
        id: 'b-existente',
        nombre: 'Campari Milano',
        marca: 'Gruppo Campari',
        categoria: 'aperitivo_bitter',
        volumenTotalMl: 750,
        volumenRestanteMl: 750,
        fechaCreacion: '2026-11-06T00:00:00Z',
        fechaActualizacion: '2026-11-06T00:00:00Z',
      },
    ]);

    render(
      <InventoryProvider repository={repoConBotellas}>
        <App />
      </InventoryProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Campari Milano')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Limpiar Despensa/i })).not.toBeInTheDocument();
  });

  it('permite crear una nueva bebida mediante el formulario modal', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Abrir modal
    fireEvent.click(screen.getByRole('button', { name: /Nueva Bebida/i }));

    expect(screen.getByText('Agregar Nueva Bebida')).toBeInTheDocument();

    // Completar campos
    fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
      target: { value: 'Fernet Branca Clásico' },
    });
    fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
      target: { value: 'Fratelli Branca' },
    });
    fireEvent.change(screen.getByLabelText(/^Categoría/i), {
      target: { value: 'aperitivo_bitter' },
    });
    fireEvent.change(screen.getByLabelText(/Capacidad Total/i), {
      target: { value: '750' },
    });
    fireEvent.change(screen.getByLabelText(/Volumen Restante/i), {
      target: { value: '750' },
    });
    fireEvent.click(screen.getByLabelText(/Marcar como Favorito/i));

    fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

    await waitFor(() => {
      expect(screen.getByText('Fernet Branca Clásico')).toBeInTheDocument();
      expect(screen.getByTestId('repisa-aperitivo_bitter')).toBeInTheDocument();
    });
  });

  it('permite editar una bebida existente', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Agregar muestra inicial
    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica y luego edición
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    fireEvent.click(screen.getByRole('button', { name: /Editar Bebida/i }));
    expect(screen.getByText('Editar Bebida')).toBeInTheDocument();

    // Modificar nombre
    const inputNombre = screen.getByLabelText(/Nombre de la Bebida/i);
    fireEvent.change(inputNombre, { target: { value: 'Gin London Dry Premium' } });

    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

    await waitFor(() => {
      expect(screen.getByText('Gin London Dry Premium')).toBeInTheDocument();
    });
  });

  it('permite abrir la ficha técnica en modo lectura desde la tarjeta de la botella', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Agregar muestra inicial
    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica
    const btnFicha = screen.getByRole('button', { name: /^Ver ficha técnica/i });
    fireEvent.click(btnFicha);

    // Debe abrir en modo lectura
    expect(screen.getByText('Ficha Técnica')).toBeInTheDocument();
    expect(screen.getByText('Modo Lectura')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Editar Bebida/i })).toBeInTheDocument();

    // Pasar a edición
    fireEvent.click(screen.getByRole('button', { name: /Editar Bebida/i }));
    expect(screen.getByText('Editar Bebida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar Cambios/i })).toBeInTheDocument();

    // Cerrar modal
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    await waitFor(() => {
      expect(screen.queryByText('Editar Bebida')).not.toBeInTheDocument();
    });
  });

  it('permite alternar favoritos y filtrar por favoritos', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Agregar muestra inicial (inicia favorita)
    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica y desmarcar favorito
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    const btnFav = screen.getByRole('button', { name: /Quitar de favoritos/i });
    fireEvent.click(btnFav);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Marcar como favorita/i })).toBeInTheDocument();
    });

    // Cerrar Ficha y activar chip "Favoritas"
    fireEvent.click(screen.getByRole('button', { name: /^Cerrar$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Favoritas/i }));

    // No debe verse la botella porque ahora no es favorita
    await waitFor(() => {
      expect(screen.getByText(/No se encontraron botellas con los filtros actuales/i)).toBeInTheDocument();
    });
  });

  it('permite ajuste rápido de volumen restante desde la Ficha Técnica', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica y controles de ajuste
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    expect(screen.getByText('250 / 750 ml (33%)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ajustar nivel/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+50 ml/i }));
    fireEvent.click(screen.getByRole('button', { name: /Aplicar/i }));
    await waitFor(() => {
      expect(screen.getByText('300 / 750 ml (40%)')).toBeInTheDocument();
    });

    // Restar 50 ml
    fireEvent.click(screen.getByRole('button', { name: /Ajustar nivel/i }));
    fireEvent.click(screen.getByRole('button', { name: /-50 ml/i }));
    fireEvent.click(screen.getByRole('button', { name: /Aplicar/i }));
    await waitFor(() => {
      expect(screen.getByText('250 / 750 ml (33%)')).toBeInTheDocument();
    });
  });

  it('solicita confirmación antes de eliminar una bebida y la elimina si se confirma', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica y click eliminar
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Eliminar$/i }));

    // Diálogo modal de confirmación
    expect(screen.getByText(/¿Estás seguro de que deseás eliminar/i)).toBeInTheDocument();

    // Cancelar primero
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getAllByText('Gin London Dry').length).toBeGreaterThanOrEqual(1);

    // Eliminar y confirmar
    fireEvent.click(screen.getByRole('button', { name: /^Eliminar$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));

    await waitFor(() => {
      expect(screen.getByText(/Tu bar está vacío por ahora/i)).toBeInTheDocument();
    });
  });

  it('permite abrir el modal de configuración desde el botón del Header y gestionar categorías', async () => {
    render(
      <InventoryProvider repository={mockRepo} categoriaRepository={mockCatRepo}>
        <App />
      </InventoryProvider>
    );

    // Botón de configuración en el Header
    const btnConfig = screen.getByRole('button', { name: /Abrir Configuración/i });
    expect(btnConfig).toBeInTheDocument();
    fireEvent.click(btnConfig);

    // Modal abierto
    expect(screen.getByText('Configuración del Bar')).toBeInTheDocument();
    expect(screen.getByText('Gestión de Categorías de Bebidas')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('Destilado').length).toBeGreaterThanOrEqual(1);
    });

    // Crear nueva categoría "Tequila Añejo"
    const inputCat = screen.getByLabelText('Nombre de nueva categoría');
    fireEvent.change(inputCat, { target: { value: 'Tequila Añejo' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ Agregar/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Tequila Añejo').length).toBeGreaterThanOrEqual(1);
    });

    // Cerrar configuración
    fireEvent.click(screen.getByLabelText('Cerrar configuración'));

    // Verificar que la nueva categoría aparece reactivamente en las píldoras de filtro
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tequila Añejo' })).toBeInTheDocument();
    });
  });

  it('permite abrir el modal de valoración financiera y visualizar métricas y desglose', async () => {
    // Sembrar dos bebidas: una con precio y otra sin precio
    await mockRepo.save({
      id: 'b-1',
      nombre: 'Gin Tanqueray',
      marca: 'Tanqueray',
      categoria: 'destilado',
      volumenTotalMl: 750,
      volumenRestanteMl: 750,
      precioEstimado: 12000,
      stockMinimoMl: 200,
      fechaCreacion: new Date().toISOString(),
      fechaActualizacion: new Date().toISOString(),
    });

    await mockRepo.save({
      id: 'b-2',
      nombre: 'Vino Malbec',
      marca: 'Catena Zapata',
      categoria: 'vino',
      volumenTotalMl: 750,
      volumenRestanteMl: 750,
      precioEstimado: undefined,
      fechaCreacion: new Date().toISOString(),
      fechaActualizacion: new Date().toISOString(),
    });

    render(
      <InventoryProvider repository={mockRepo} categoriaRepository={mockCatRepo}>
        <App />
      </InventoryProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Gin Tanqueray')).toBeInTheDocument();
    });

    // Clic en la tarjeta de valor estimado
    const cardValor = screen.getByTestId('card-valor-estimado');
    expect(cardValor).toBeInTheDocument();
    expect(screen.getByText(/1 sin cotizar/i)).toBeInTheDocument();

    fireEvent.click(cardValor);

    // Modal de Valoración abierto
    const modal = screen.getByRole('dialog');
    expect(within(modal).getByText('Valoración del Bar')).toBeInTheDocument();
    expect(within(modal).getByTestId('aviso-botellas-sin-precio')).toHaveTextContent(/1 botella sin precio estimado/i);
    expect(within(modal).getByText('Destilado')).toBeInTheDocument();
    expect(within(modal).getByText('(100%)')).toBeInTheDocument();

    // Cerrar modal
    fireEvent.click(within(modal).getByLabelText('Cerrar modal de métricas'));
    await waitFor(() => {
      expect(screen.queryByText('Valoración del Bar')).toBeNull();
    });
  });

  it('permite abrir el panel de alertas de stock y reponer volumen rápidamente', async () => {
    // Sembrar bebida en nivel crítico (restan 100 ml y el umbral es 250 ml)
    await mockRepo.save({
      id: 'b-critica',
      nombre: 'Vermut Rosso',
      marca: 'Carpano',
      categoria: 'aperitivo_bitter',
      volumenTotalMl: 1000,
      volumenRestanteMl: 100,
      stockMinimoMl: 250,
      fechaCreacion: new Date().toISOString(),
      fechaActualizacion: new Date().toISOString(),
    });

    render(
      <InventoryProvider repository={mockRepo} categoriaRepository={mockCatRepo}>
        <App />
      </InventoryProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Vermut Rosso')).toBeInTheDocument();
    });

    // Clic en la tarjeta de alertas de stock
    const cardAlertas = screen.getByTestId('card-alertas-stock');
    expect(cardAlertas).toBeInTheDocument();
    expect(screen.getByText('Crítico')).toBeInTheDocument();

    fireEvent.click(cardAlertas);

    // Modal de Alertas abierto
    expect(screen.getByText('Alertas de Stock Bajo')).toBeInTheDocument();
    expect(screen.getByText(/Restan 100 ml/i)).toBeInTheDocument();
    expect(screen.getByText(/Umbral: 250 ml/i)).toBeInTheDocument();
    expect(screen.getByText(/Faltan/i)).toBeInTheDocument();
    expect(screen.getByText(/150 ml/i)).toBeInTheDocument();

    // Acción rápida: Botella Llena (1000 ml)
    const btnLlenar = screen.getByText(/Botella Llena \(1000 ml\)/i);
    fireEvent.click(btnLlenar);

    // Cerrar modal de alertas
    fireEvent.click(screen.getByLabelText('Cerrar modal de alertas'));

    // Esperar a que se actualice la despensa con 1000 ml (verificado en Ficha Técnica)
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Vermut Rosso/i }));
    await waitFor(() => {
      expect(screen.getByText('1000 / 1000 ml (100%)')).toBeInTheDocument();
    });
  });

  it('preserva la estructura del DOM y no desmonta las tarjetas durante ajustes rápidos ni alternancia de favoritos (Issue #25)', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Agregar botella de prueba
    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    // Abrir Ficha Técnica y ajustar volumen +50 ml
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    expect(screen.getByText('250 / 750 ml (33%)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ajustar nivel/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+50 ml/i }));
    fireEvent.click(screen.getByRole('button', { name: /Aplicar/i }));

    // El mensaje de carga de lista no debe aparecer nunca
    expect(screen.queryByText(/Cargando inventario local.../i)).toBeNull();
    // La Ficha y la repisa permanecen en el DOM actualizadas
    await waitFor(() => {
      expect(screen.getByText('300 / 750 ml (40%)')).toBeInTheDocument();
    });

    // Alternar favoritos
    const btnFav = screen.getByRole('button', { name: /Quitar de favoritos/i });
    fireEvent.click(btnFav);

    expect(screen.queryByText(/Cargando inventario local.../i)).toBeNull();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Marcar como favorita/i })).toBeInTheDocument();
    });
  });

  it('realiza rollback automático y muestra toast descriptivo ante error al guardar en el repositorio (Issue #25)', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    // Agregar botella
    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    expect(screen.getByText('250 / 750 ml (33%)')).toBeInTheDocument();

    // Simular error de cuota / fallo en almacenamiento local
    const spySave = vi.spyOn(mockRepo, 'save').mockRejectedValueOnce(new Error('QuotaExceededError'));

    // Abrir controles de ajuste e intentar ajustar volumen
    fireEvent.click(screen.getByRole('button', { name: /Ajustar nivel/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+50 ml/i }));
    fireEvent.click(screen.getByRole('button', { name: /Aplicar/i }));

    // Debe mostrar la notificación toast de error
    await waitFor(() => {
      expect(
        screen.getByText(/No se pudo ajustar el volumen: error al guardar en el almacenamiento local/i)
      ).toBeInTheDocument();
    });

    // Debe haber revertido (rollback) el volumen al valor previo
    expect(screen.getByText('250 / 750 ml (33%)')).toBeInTheDocument();
    spySave.mockRestore();
  });

  it('sincroniza la calificación entre botellas hermanas (activas y archivadas) y hereda en nuevas altas (Issue #64)', async () => {
    const ahora = '2026-11-10T00:00:00.000Z';
    const activa1: Bebida = {
      id: 'b-act-1',
      nombre: 'Aperitivo Bitter',
      marca: 'Campari',
      categoria: 'aperitivo_bitter',
      volumenTotalMl: 750,
      volumenRestanteMl: 500,
      esFavorito: false,
      fechaCreacion: ahora,
      fechaActualizacion: ahora,
    };
    const archivada2: Bebida = {
      id: 'b-arch-2',
      nombre: ' aperitivo   bitter ',
      marca: 'CAMPARI',
      categoria: 'aperitivo_bitter',
      volumenTotalMl: 750,
      volumenRestanteMl: 0,
      esFavorito: false,
      archivada: true,
      fechaCreacion: ahora,
      fechaActualizacion: ahora,
    };
    const distinta: Bebida = {
      id: 'b-otra',
      nombre: 'Branca',
      marca: 'Fernet Branca',
      categoria: 'aperitivo_bitter',
      volumenTotalMl: 750,
      volumenRestanteMl: 700,
      esFavorito: false,
      fechaCreacion: ahora,
      fechaActualizacion: ahora,
    };

    await mockRepo.save(activa1);
    await mockRepo.save(archivada2);
    await mockRepo.save(distinta);

    render(
      <InventoryProvider repository={mockRepo} categoriaRepository={mockCatRepo}>
        <App />
      </InventoryProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Aperitivo Bitter')).toBeInTheDocument();
    });

    // Calificar con 4 estrellas desde la Ficha Técnica de la botella activa
    fireEvent.click(screen.getByTestId('botella-repisa-b-act-1'));
    fireEvent.click(screen.getByTestId('ficha-rating-star-4'));

    await waitFor(async () => {
      const b1 = await mockRepo.getById('b-act-1');
      const b2 = await mockRepo.getById('b-arch-2');
      const b3 = await mockRepo.getById('b-otra');
      expect(b1?.rating).toBe(4);
      expect(b2?.rating).toBe(4);
      expect(b3?.rating).toBeUndefined();
    });

    // Cerrar ficha y ver también "Todas" en panel Filtros (N) para verificar que la archivada refleja las 4 estrellas
    fireEvent.click(screen.getByRole('button', { name: /^Cerrar$/i }));
    fireEvent.click(screen.getByTestId('btn-toggle-filtros'));
    fireEvent.click(screen.getByRole('button', { name: 'Todas las botellas' }));
    await waitFor(() => {
      expect(screen.getByTestId('botella-repisa-b-arch-2')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('botella-repisa-b-arch-2'));
    await waitFor(() => {
      expect(screen.getByTestId('ficha-rating-star-4')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
    fireEvent.click(screen.getByRole('button', { name: /^Cerrar$/i }));

    // Crear una tercera botella igual: debe heredar 4 estrellas automáticamente en el modal
    fireEvent.click(screen.getByRole('button', { name: /Nueva Bebida/i }));
    fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
      target: { value: 'Aperitivo Bitter' },
    });
    fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
      target: { value: 'Campari' },
    });
    expect(screen.getByTestId('form-rating-bebida-star-4')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Cambiar manualmente a 5 estrellas al crear debe propagar 5 estrellas a las hermanas
    fireEvent.click(screen.getByTestId('form-rating-bebida-star-5'));
    fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

    await waitFor(async () => {
      const todas = await mockRepo.getAll();
      const campari = todas.filter((b) => b.marca.toLowerCase() === 'campari');
      expect(campari).toHaveLength(3);
      expect(campari.every((b) => b.rating === 5)).toBe(true);
    });

    // Crear una cuarta botella igual y limpiar el rating heredado propaga undefined a todas las hermanas
    fireEvent.click(screen.getByRole('button', { name: /Nueva Bebida/i }));
    fireEvent.change(screen.getByLabelText(/Nombre de la Bebida/i), {
      target: { value: 'Aperitivo Bitter' },
    });
    fireEvent.change(screen.getByLabelText(/Marca \/ Destilería/i), {
      target: { value: 'Campari' },
    });
    expect(screen.getByTestId('form-rating-bebida-star-5')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    fireEvent.click(screen.getByTestId('form-rating-bebida-star-5'));
    fireEvent.click(screen.getByRole('button', { name: /Crear Bebida/i }));

    await waitFor(async () => {
      const todas = await mockRepo.getAll();
      const campari = todas.filter((b) => b.marca.toLowerCase() === 'campari');
      expect(campari).toHaveLength(4);
      expect(campari.every((b) => b.rating === undefined)).toBe(true);
    });
  });

  it('hace rollback atómico de todas las botellas hermanas si falla el guardado en la segunda botella (Issue #64 - Caso de falla 1)', async () => {
    const ahora = '2026-11-10T00:00:00.000Z';
    await mockRepo.save({
      id: 'hermana-1',
      nombre: 'Gin London Dry',
      marca: 'Beefeater',
      categoria: 'destilado',
      volumenTotalMl: 750,
      volumenRestanteMl: 600,
      esFavorito: false,
      rating: 3,
      fechaCreacion: ahora,
      fechaActualizacion: ahora,
    });
    await mockRepo.save({
      id: 'hermana-2',
      nombre: 'Gin London Dry',
      marca: 'Beefeater',
      categoria: 'destilado',
      volumenTotalMl: 750,
      volumenRestanteMl: 0,
      esFavorito: false,
      archivada: true,
      rating: 3,
      fechaCreacion: ahora,
      fechaActualizacion: ahora,
    });

    render(
      <InventoryProvider repository={mockRepo} categoriaRepository={mockCatRepo}>
        <App />
      </InventoryProvider>
    );

    fireEvent.click(screen.getByTestId('btn-toggle-filtros'));
    fireEvent.click(screen.getByRole('button', { name: 'Todas las botellas' }));
    await waitFor(() => {
      expect(screen.getByTestId('botella-repisa-hermana-1')).toBeInTheDocument();
      expect(screen.getByTestId('botella-repisa-hermana-2')).toBeInTheDocument();
    });

    // Abrir Ficha de hermana-1 y verificar 3 estrellas
    fireEvent.click(screen.getByTestId('botella-repisa-hermana-1'));
    await waitFor(() => {
      expect(screen.getByTestId('ficha-rating-star-3')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    const originalSave = mockRepo.save.bind(mockRepo);
    let llamadas = 0;
    const spySave = vi.spyOn(mockRepo, 'save').mockImplementation(async (bebida) => {
      llamadas += 1;
      if (llamadas === 2) {
        throw new Error('Fallo de red o almacenamiento al actualizar segunda botella');
      }
      return originalSave(bebida);
    });

    fireEvent.click(screen.getByTestId('ficha-rating-star-5'));

    await waitFor(() => {
      expect(
        screen.getByText(
          /No se pudo actualizar la calificación de la bebida: error al guardar en el almacenamiento local/i
        )
      ).toBeInTheDocument();
    });

    // Tanto en UI como en el repositorio ambas botellas conservan el rating original (3)
    expect(screen.getByTestId('ficha-rating-star-3')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByTestId('ficha-rating-star-5')).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    const b1Repo = await mockRepo.getById('hermana-1');
    const b2Repo = await mockRepo.getById('hermana-2');
    expect(b1Repo?.rating).toBe(3);
    expect(b2Repo?.rating).toBe(3);

    spySave.mockRestore();
  });

  it('cierra automáticamente la Ficha Técnica al archivar una botella estando en vista Activas (#72)', async () => {
    render(
      <InventoryProvider repository={mockRepo}>
        <App />
      </InventoryProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ Botella de Prueba/i }));
    await waitFor(() => {
      expect(screen.getByText('Gin London Dry')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Gin London Dry/i }));
    expect(screen.getByText('Ficha Técnica')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Archivar$/i }));
    await waitFor(() => {
      expect(screen.queryByText('Ficha Técnica')).not.toBeInTheDocument();
    });
  });
});
