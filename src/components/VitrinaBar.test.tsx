import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VitrinaBar } from './VitrinaBar';
import { Bebida } from '../domain/models/bebida';

const crearBebida = (overrides: Partial<Bebida>): Bebida => ({
  id: 'b1',
  nombre: 'Beefeater Gin',
  marca: 'Beefeater',
  categoria: 'destilado',
  volumenTotalMl: 750,
  volumenRestanteMl: 500,
  stockMinimoMl: 150,
  esFavorito: false,
  fechaCreacion: '2026-01-01T00:00:00.000Z',
  fechaActualizacion: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('VitrinaBar', () => {
  it('agrupa las bebidas en repisas horizontales por categoría con contador y enlace Ver todas', () => {
    const bebidas: Bebida[] = [
      crearBebida({ id: '1', nombre: 'Beefeater Gin', categoria: 'destilado' }),
      crearBebida({ id: '2', nombre: 'Tanqueray Ten', categoria: 'destilado' }),
      crearBebida({ id: '3', nombre: 'Campari Bitter', categoria: 'aperitivo_bitter' }),
    ];

    render(<VitrinaBar bebidas={bebidas} onSelectBebida={vi.fn()} />);

    expect(screen.getByTestId('repisa-destilado')).toBeInTheDocument();
    expect(screen.getByTestId('repisa-aperitivo_bitter')).toBeInTheDocument();
    expect(screen.getByTestId('repisa-destilado')).toHaveTextContent('2');
    expect(screen.getByTestId('repisa-aperitivo_bitter')).toHaveTextContent('1');
    expect(screen.getAllByRole('button', { name: /Ver todas →/i })).toHaveLength(2);
    // No se renderizan repisas vacías
    expect(screen.queryByTestId('repisa-licor')).not.toBeInTheDocument();
  });

  it('renderiza indicadores pasivos (favorito, rating, stock bajo) en el canto frontal de la repisa sin exponer botones destructivos ni sliders', () => {
    const bebidas: Bebida[] = [
      crearBebida({
        id: '1',
        nombre: 'Campari',
        categoria: 'aperitivo_bitter',
        volumenRestanteMl: 100,
        stockMinimoMl: 200,
        esFavorito: true,
        rating: 5,
      }),
    ];

    render(<VitrinaBar bebidas={bebidas} onSelectBebida={vi.fn()} />);

    const repisa = screen.getByTestId('repisa-aperitivo_bitter');
    expect(repisa).toHaveTextContent('♥');
    expect(repisa).toHaveTextContent('★ 5');
    expect(screen.getByLabelText('Stock bajo')).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Archivar/i })).not.toBeInTheDocument();
  });

  it('dispara onSelectBebida al tocar una botella', () => {
    const onSelect = vi.fn();
    const bebida = crearBebida({ id: 'g1', nombre: 'Hendricks Gin', categoria: 'destilado' });

    render(<VitrinaBar bebidas={[bebida]} onSelectBebida={onSelect} />);
    fireEvent.click(screen.getByTestId('botella-repisa-g1'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(bebida);
  });

  it('expande la categoría al tocar Ver todas → y vuelve con ← Volver a Vitrina', () => {
    const bebidas: Bebida[] = [
      crearBebida({ id: '1', nombre: 'Beefeater Gin', categoria: 'destilado' }),
      crearBebida({ id: '2', nombre: 'Campari', categoria: 'aperitivo_bitter' }),
    ];

    render(<VitrinaBar bebidas={bebidas} onSelectBebida={vi.fn()} />);
    const verTodasButtons = screen.getAllByRole('button', { name: /Ver todas →/i });
    fireEvent.click(verTodasButtons[0]);

    expect(screen.getByTestId('vitrina-expandida-destilado')).toBeInTheDocument();
    expect(screen.queryByTestId('repisa-aperitivo_bitter')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Volver a Vitrina/i }));
    expect(screen.getByTestId('vitrina-bar')).toBeInTheDocument();
    expect(screen.getByTestId('repisa-aperitivo_bitter')).toBeInTheDocument();
  });

  it('usa la categoría "otro" como fallback para categorías huérfanas', () => {
    const bebidas: Bebida[] = [
      crearBebida({ id: 'x1', nombre: 'Bebida Misteriosa', categoria: 'inexistente_xyz' as any }),
    ];

    render(<VitrinaBar bebidas={bebidas} onSelectBebida={vi.fn()} />);
    expect(screen.getByTestId('repisa-otro')).toBeInTheDocument();
    expect(screen.getByTestId('repisa-otro')).toHaveTextContent('Bebida Misteriosa');
  });

  it('usa placeholder uniforme cuando falta foto o falla la carga y se resetea al cambiar foto', () => {
    const fotoRota = 'data:image/png;base64,iVBORw0KGgo=';
    const fotoNueva = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const bebida = crearBebida({ id: 'f1', nombre: 'Con Foto', foto: fotoRota });

    const { rerender } = render(<VitrinaBar bebidas={[bebida]} onSelectBebida={vi.fn()} />);

    const img = screen.getByAltText('Botella de Con Foto') as HTMLImageElement;
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');

    fireEvent.error(img);
    expect(screen.queryByAltText('Botella de Con Foto')).not.toBeInTheDocument();

    rerender(
      <VitrinaBar
        bebidas={[{ ...bebida, foto: fotoNueva }]}
        onSelectBebida={vi.fn()}
      />
    );
    expect(screen.getByAltText('Botella de Con Foto')).toBeInTheDocument();
  });

  it('vuelve automáticamente a Vitrina si la categoría expandida queda vacía tras un filtro', () => {
    const destilado = crearBebida({ id: '1', nombre: 'Gin', categoria: 'destilado' });
    const aperitivo = crearBebida({ id: '2', nombre: 'Campari', categoria: 'aperitivo_bitter' });

    const { rerender } = render(
      <VitrinaBar bebidas={[destilado, aperitivo]} onSelectBebida={vi.fn()} />
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Ver todas →/i })[0]);
    expect(screen.getByTestId('vitrina-expandida-destilado')).toBeInTheDocument();

    rerender(<VitrinaBar bebidas={[aperitivo]} onSelectBebida={vi.fn()} />);
    expect(screen.getByTestId('vitrina-bar')).toBeInTheDocument();
    expect(screen.getByTestId('repisa-aperitivo_bitter')).toBeInTheDocument();
  });

  it('separa por subcategorías dentro de una categoría y permite anidar Ver más → hasta la subcategoría', () => {
    const bebidas: Bebida[] = [
      crearBebida({ id: 'g1', nombre: 'Beefeater', categoria: 'destilado', subcategoria: 'Gin' }),
      crearBebida({ id: 'g2', nombre: 'Tanqueray', categoria: 'destilado', subcategoria: 'Gin' }),
      crearBebida({ id: 'w1', nombre: 'Jameson', categoria: 'destilado', subcategoria: 'Whisky' }),
      crearBebida({ id: 's1', nombre: 'Destilado Artesanal', categoria: 'destilado' }),
    ];

    const { rerender } = render(<VitrinaBar bebidas={bebidas} onSelectBebida={vi.fn()} />);

    // Nivel 1 -> Nivel 2 (Categoría con repisas por subcategoría)
    fireEvent.click(screen.getByRole('button', { name: /Ver todas →/i }));
    expect(screen.getByTestId('vitrina-expandida-destilado')).toBeInTheDocument();
    expect(screen.getByTestId('repisa-sub-gin')).toHaveTextContent('2');
    expect(screen.getByTestId('repisa-sub-whisky')).toHaveTextContent('1');
    expect(screen.getByTestId('repisa-sub-__sin_subcategoria__')).toHaveTextContent('1');

    // Nivel 2 -> Nivel 3 (Subcategoría en grilla)
    const verMasButtons = screen.getAllByRole('button', { name: /Ver más →/i });
    fireEvent.click(verMasButtons[0]); // Gin (orden alfabético)
    expect(screen.getByTestId('vitrina-subcategoria-gin')).toBeInTheDocument();
    expect(screen.getByTestId('botella-repisa-g1')).toBeInTheDocument();
    expect(screen.getByTestId('botella-repisa-g2')).toBeInTheDocument();
    expect(screen.queryByTestId('botella-repisa-w1')).not.toBeInTheDocument();

    // Auto-colapso Nivel 3 -> Nivel 2 si el filtro vacía esa subcategoría
    rerender(
      <VitrinaBar
        bebidas={[bebidas[2], bebidas[3]]}
        onSelectBebida={vi.fn()}
      />
    );
    expect(screen.getByTestId('vitrina-expandida-destilado')).toBeInTheDocument();
    expect(screen.queryByTestId('vitrina-subcategoria-gin')).not.toBeInTheDocument();

    // Volver a Vitrina principal
    fireEvent.click(screen.getByRole('button', { name: /Volver a Vitrina/i }));
    expect(screen.getByTestId('vitrina-bar')).toBeInTheDocument();
  });

  it('aísla el contexto de apilamiento en RepisaHorizontal y GrillaBotellas sin usar z-10 para no superponerse a los filtros sticky', () => {
    const bebidas: Bebida[] = [
      crearBebida({ id: 'b1', nombre: 'Beefeater Gin', categoria: 'destilado' }),
      crearBebida({ id: 'b2', nombre: 'Tanqueray Ten', categoria: 'destilado' }),
    ];

    render(<VitrinaBar bebidas={bebidas} onSelectBebida={vi.fn()} />);

    // Vista RepisaHorizontal
    const repisa = screen.getByTestId('repisa-destilado');
    const plankRepisa = repisa.querySelector('.vitrina-shelf-plank');
    expect(plankRepisa).toHaveClass('relative', 'z-0');
    const contenedorRepisa = plankRepisa?.parentElement;
    expect(contenedorRepisa).toHaveClass('isolate');
    const filaBotellas = plankRepisa?.previousElementSibling;
    expect(filaBotellas).toHaveClass('relative', 'z-[1]');
    expect(filaBotellas).not.toHaveClass('z-10');

    // Vista GrillaBotellas (categoría sin subcategorías)
    fireEvent.click(screen.getByRole('button', { name: /Ver todas →/i }));
    const expandida = screen.getByTestId('vitrina-expandida-destilado');
    const planksGrilla = expandida.querySelectorAll('.vitrina-shelf-plank');
    expect(planksGrilla).toHaveLength(2);
    planksGrilla.forEach((plank) => {
      expect(plank).toHaveClass('relative', 'z-0');
      expect(plank.parentElement).toHaveClass('isolate');
      const contenedorBotella = plank.previousElementSibling;
      expect(contenedorBotella).toHaveClass('relative', 'z-[1]');
      expect(contenedorBotella).not.toHaveClass('z-10');
    });
  });
});
