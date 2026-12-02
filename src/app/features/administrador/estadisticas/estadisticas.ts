import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase.service.js';

interface Compra {
  id_compra: number;
  fecha_compra: string;
  total: number;
  estado: string;
}

interface ProductoVendido {
  nombre: string;
  cantidad: number;
}

interface DetalleProducto {
  cantidad: number;
  id_producto: number | null;
  id_compra: number;
  productos: { nombre: string } | null;
}

@Component({
  selector: 'app-estadisticas-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './estadisticas.html',
  styleUrl: './estadisticas.css',
})
export class Estadisticas implements OnInit {
  private readonly supabase = inject(SupabaseService).client;

  fecha = this.obtenerFechaActual();
  cargando = false;
  error = '';

  facturacionDiaria = 0;
  comprasDiarias = 0;
  entradasVendidas = 0;
  productoMasVendido: ProductoVendido | null = null;

  async ngOnInit(): Promise<void> {
    await this.cargarEstadisticas();
  }

  obtenerFechaActual(): string {
    const ahora = new Date();
    const anio = ahora.getFullYear();
    const mes = String(ahora.getMonth() + 1).padStart(2, '0');
    const dia = String(ahora.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  }

  private obtenerLimitesDia(fecha: string): {
    inicio: string;
    fin: string;
  } {
    const [anio, mes, dia] = fecha.split('-').map(Number);

    // Se construyen las fechas usando la zona horaria local.
    // Luego se convierten a UTC para consultar correctamente timestamptz.
    const inicio = new Date(anio, mes - 1, dia);
    const fin = new Date(anio, mes - 1, dia + 1);

    return {
      inicio: inicio.toISOString(),
      fin: fin.toISOString(),
    };
  }

  private fechaValida(fecha: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return false;
    }

    const [anio, mes, dia] = fecha.split('-').map(Number);
    const fechaConstruida = new Date(anio, mes - 1, dia);

    return (
      fechaConstruida.getFullYear() === anio &&
      fechaConstruida.getMonth() === mes - 1 &&
      fechaConstruida.getDate() === dia
    );
  }

  async cargarEstadisticas(): Promise<void> {
    this.error = '';

    if (
      !this.fecha ||
      !this.fechaValida(this.fecha) ||
      this.fecha > this.obtenerFechaActual()
    ) {
      this.error = 'Selecciona una fecha valida, que no sea futura.';
      return;
    }

    this.cargando = true;

    try {
      const { inicio, fin } = this.obtenerLimitesDia(this.fecha);

      const { data: compras, error: errorCompras } =
        await this.supabase
          .from('compras')
          .select(
            'id_compra, fecha_compra, total, estado',
          )
          .gte('fecha_compra', inicio)
          .lt('fecha_compra', fin)
          .eq('estado', 'confirmada');

      if (errorCompras) {
        throw errorCompras;
      }

      const listaCompras = (compras ?? []) as Compra[];

      this.facturacionDiaria = listaCompras.reduce(
        (total, compra) =>
          total + Number(compra.total || 0),
        0,
      );

      this.comprasDiarias = listaCompras.length;

      const idsCompras = listaCompras.map(
        (compra) => compra.id_compra,
      );

      // Reiniciamos los indicadores antes de calcularlos.
      this.entradasVendidas = 0;
      this.productoMasVendido = null;

      // Sin compras confirmadas no hay entradas ni productos
      // vendidos que contabilizar para el dia seleccionado.
      if (idsCompras.length === 0) {
        return;
      }

      const { count, error: errorEntradas } =
        await this.supabase
          .from('entradas')
          .select('id_entrada', {
            count: 'exact',
            head: true,
          })
          .in('id_compra', idsCompras);

      if (errorEntradas) {
        throw errorEntradas;
      }

      this.entradasVendidas = count ?? 0;

      // Ahora solo consultamos productos de las compras
      // confirmadas del dia seleccionado.
      const { data: detalles, error: errorDetalles } =
        await this.supabase
          .from('detalle_compra')
          .select(`
            cantidad,
            id_producto,
            id_compra,
            productos (nombre)
          `)
          .in('id_compra', idsCompras)
          .not('id_producto', 'is', null);

      if (errorDetalles) {
        throw errorDetalles;
      }

      const cantidades = new Map<string, number>();

      for (const detalle of (detalles ?? []) as unknown as DetalleProducto[]) {
        const nombre = detalle.productos?.nombre;

        if (!nombre) {
          continue;
        }

        const cantidad = Number(detalle.cantidad || 0);

        cantidades.set(
          nombre,
          (cantidades.get(nombre) ?? 0) + cantidad,
        );
      }

      const ordenados = [...cantidades.entries()]
        .map(([nombre, cantidad]) => ({
          nombre,
          cantidad,
        }))
        .sort((a, b) => b.cantidad - a.cantidad);

      this.productoMasVendido = ordenados[0] ?? null;
    } catch (error) {
      console.error(
        'Error al cargar estadisticas:',
        error,
      );

      this.error = 'No se pudieron cargar las estadisticas. Verifica los permisos y la conexion.';
    } finally {
      this.cargando = false;
    }
  }
}
