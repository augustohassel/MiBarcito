import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { BebidaCard } from './BebidaCard';
import { Bebida } from '../domain/models/bebida';

describe('BebidaCard Component', () => {
  const bebidaMock: Bebida = {
    id: 'test-card-1',
    nombre: 'Whisky Single Malt',
    marca: 'Glenfiddich',
    categoria: 'destilado',
    volumenTotalMl: 700,
    volumenRestanteMl: 350,
    graduacionAlcoholica: 40,
    precioEstimado: 45000,
    stockMinimoMl: 100,
    esFavorito: false,
    fechaCreacion: '2026-11-03T00:00:00Z',
    fechaActualizacion: '2026-11-03T00:00:00Z',
  };

  it('renderiza correctamente el nombre, marca, volumen y categoría', () => {
    render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    expect(screen.getByText('Whisky Single Malt')).toBeInTheDocument();
    expect(screen.getByText('Glenfiddich')).toBeInTheDocument();
    expect(screen.getByText('Destilado')).toBeInTheDocument();
    expect(screen.getByText(/350 \/ 700 ml \(50%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/40% ABV/i)).toBeInTheDocument();
  });

  it('muestra badge de stock bajo cuando el volumen restante es menor o igual al umbral', () => {
    const bebidaBajoStock: Bebida = {
      ...bebidaMock,
      volumenRestanteMl: 80,
      stockMinimoMl: 100,
    };

    render(
      <BebidaCard
        bebida={bebidaBajoStock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    expect(screen.getByText(/Stock Bajo/i)).toBeInTheDocument();
  });

  it('dispara onToggleFavorito al hacer click en el corazón de favorito', () => {
    const onToggle = vi.fn();
    render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={onToggle}
        onAjustarVolumen={vi.fn()}
      />
    );

    const btnFav = screen.getByRole('button', { name: /Agregar a favoritos/i });
    expect(btnFav).toHaveTextContent('♡');
    fireEvent.click(btnFav);
    expect(onToggle).toHaveBeenCalledWith(bebidaMock);
  });

  it('mantiene el nivel protegido al scrollear y despliega slider, atajos y pasos al tocar Ajustar', () => {
    const onAjustar = vi.fn();
    render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={onAjustar}
      />
    );

    // Por defecto el slider NO está visible (evita toques accidentales al scrollear en móvil)
    expect(screen.queryByRole('slider', { name: /Nivel de Whisky Single Malt/i })).not.toBeInTheDocument();

    // Abrir controles de nivel con el botón "Ajustar"
    fireEvent.click(screen.getByRole('button', { name: /Ajustar nivel de Whisky Single Malt/i }));

    // Slider
    const slider = screen.getByRole('slider', { name: /Nivel de Whisky Single Malt/i });
    fireEvent.change(slider, { target: { value: '500' } });
    expect(onAjustar).toHaveBeenCalledWith(bebidaMock, 500);

    // Atajos Vacía / Llena
    fireEvent.click(screen.getByRole('button', { name: /^Vacía$/i }));
    expect(onAjustar).toHaveBeenCalledWith(bebidaMock, 0);

    fireEvent.click(screen.getByRole('button', { name: /^Llena$/i }));
    expect(onAjustar).toHaveBeenCalledWith(bebidaMock, 700);

    // Click -50 ml
    fireEvent.click(screen.getByRole('button', { name: /-50 ml/i }));
    expect(onAjustar).toHaveBeenCalledWith(bebidaMock, 300);

    // Click +50 ml
    fireEvent.click(screen.getByRole('button', { name: /\+50 ml/i }));
    expect(onAjustar).toHaveBeenCalledWith(bebidaMock, 400);

    // Cerrar controles con "Listo"
    fireEvent.click(screen.getByRole('button', { name: /Cerrar ajuste de nivel de Whisky Single Malt/i }));
    expect(screen.queryByRole('slider', { name: /Nivel de Whisky Single Malt/i })).not.toBeInTheDocument();
  });

  it('dispara onEditar y onEliminar con los datos de la bebida', () => {
    const onEditar = vi.fn();
    const onEliminar = vi.fn();

    render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={onEditar}
        onEliminar={onEliminar}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Editar/i }));
    expect(onEditar).toHaveBeenCalledWith(bebidaMock);

    fireEvent.click(screen.getByRole('button', { name: /Eliminar/i }));
    expect(onEliminar).toHaveBeenCalledWith(bebidaMock);
  });

  it('permite abrir la ficha técnica mediante el botón Ficha o la cabecera interactiva', () => {
    const onVerFicha = vi.fn();

    render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
        onVerFicha={onVerFicha}
      />
    );

    // Botón Ficha en el footer
    const btnFicha = screen.getByRole('button', { name: /^Ver ficha técnica/i });
    fireEvent.click(btnFicha);
    expect(onVerFicha).toHaveBeenCalledTimes(1);
    expect(onVerFicha).toHaveBeenCalledWith(bebidaMock);

    // Cabecera interactiva
    const headerFicha = screen.getByRole('button', { name: /^Abrir ficha técnica/i });
    fireEvent.click(headerFicha);
    expect(onVerFicha).toHaveBeenCalledTimes(2);
  });

  it('muestra la subcategoría si es válida y la oculta si fue eliminada de la taxonomía', () => {
    const bebidaConSubcat: Bebida = {
      ...bebidaMock,
      subcategoria: 'Whisky',
    };

    const { rerender } = render(
      <BebidaCard
        bebida={bebidaConSubcat}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    expect(screen.getByText('Whisky')).toBeInTheDocument();

    const bebidaConSubcatInvalida: Bebida = {
      ...bebidaMock,
      subcategoria: 'SubcatInexistente',
    };

    rerender(
      <BebidaCard
        bebida={bebidaConSubcatInvalida}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    expect(screen.queryByText('SubcatInexistente')).not.toBeInTheDocument();
  });

  it('soporta notas, badge de recompra y botón de archivar/desarchivar (#53)', () => {
    const onToggleArchivar = vi.fn();
    const bebidaAvanzada: Bebida = {
      ...bebidaMock,
      notas: 'Notas florales con final ahumado persistente.',
      recomprar: true,
      archivada: false,
    };

    const { rerender } = render(
      <BebidaCard
        bebida={bebidaAvanzada}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
        onToggleArchivar={onToggleArchivar}
      />
    );

    expect(screen.getByText(/"Notas florales con final ahumado persistente\."/i)).toBeInTheDocument();
    expect(screen.getByText('Recomprar')).toBeInTheDocument();

    const btnArchivar = screen.getByRole('button', { name: /Archivar/i });
    fireEvent.click(btnArchivar);
    expect(onToggleArchivar).toHaveBeenCalledWith(bebidaAvanzada);

    // Rerender como archivada
    rerender(
      <BebidaCard
        bebida={{ ...bebidaAvanzada, archivada: true }}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
        onToggleArchivar={onToggleArchivar}
      />
    );

    expect(screen.getByText(/Archivada/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Desarchivar/i })).toBeInTheDocument();
  });

  it('permite calificar y limpiar la calificación desde las estrellas sin afectar favorito ni abrir ficha técnica por clic o teclado', () => {
    const onCambiarRating = vi.fn();
    const onVerFicha = vi.fn();

    const { rerender } = render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
        onVerFicha={onVerFicha}
        onCambiarRating={onCambiarRating}
      />
    );

    const star4 = screen.getByTestId('rating-bebida-test-card-1-star-4');
    // Verifica que no haya botones anidados dentro de role="button" de la cabecera
    expect(star4.closest('[role="button"]')).toBeNull();

    fireEvent.keyDown(star4, { key: 'Enter', code: 'Enter' });
    fireEvent.keyDown(star4, { key: ' ', code: 'Space' });
    fireEvent.click(star4);
    expect(onCambiarRating).toHaveBeenCalledWith(bebidaMock, 4);
    expect(onVerFicha).not.toHaveBeenCalled();

    const bebidaCalificada = { ...bebidaMock, rating: 4 };
    rerender(
      <BebidaCard
        bebida={bebidaCalificada}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
        onVerFicha={onVerFicha}
        onCambiarRating={onCambiarRating}
      />
    );

    fireEvent.click(screen.getByTestId('rating-bebida-test-card-1-star-4'));
    expect(onCambiarRating).toHaveBeenLastCalledWith(bebidaCalificada, undefined);
    expect(onVerFicha).not.toHaveBeenCalled();
  });

  it('muestra miniatura de la botella cuando hay foto y placeholder cuando no hay o falla la carga', () => {
    const { rerender } = render(
      <BebidaCard
        bebida={bebidaMock}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    expect(screen.getByTestId('bebida-card-foto-placeholder')).toBeInTheDocument();

    const bebidaConFoto: Bebida = {
      ...bebidaMock,
      foto: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    };

    rerender(
      <BebidaCard
        bebida={bebidaConFoto}
        onEditar={vi.fn()}
        onEliminar={vi.fn()}
        onToggleFavorito={vi.fn()}
        onAjustarVolumen={vi.fn()}
      />
    );

    const img = screen.getByAltText('Botella de Whisky Single Malt');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', bebidaConFoto.foto);
    expect(screen.queryByTestId('bebida-card-foto-placeholder')).not.toBeInTheDocument();

    // Error de carga => fallback al placeholder
    fireEvent.error(img);
    expect(screen.getByTestId('bebida-card-foto-placeholder')).toBeInTheDocument();
  });
});
