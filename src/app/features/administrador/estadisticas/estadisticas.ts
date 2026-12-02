import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { SupabaseService } from '../../../core/services/supabase.service.js';

interface Compra {
  id_compra: number;
  fecha_compra?: string;
  total: number | string | null;
  estado: string;
}

interface ProductoRelacionado {
  nombre: string;
}

interface DetalleProducto {
  cantidad: number;
  id_producto: number | null;
  id_compra: number;
  productos: ProductoRelacionado | ProductoRelacionado[] | null;
}

interface VisitaPelicula {
  id_pelicula: number | string;
}

interface PeliculaDatos {
  id_pelicula: number | string;
  titulo: string | null;
  imagen: string | null;
}

interface PeliculaVisitada {
  id_pelicula: number;
  titulo: string;
  imagen: string | null;
  visitas: number;
}

interface LimitesPeriodo {
  inicio: Date;
  fin: Date;
}

@Component({
  selector: 'app-estadisticas-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './estadisticas.html',
  styleUrl: './estadisticas.css'
})
export class Estadisticas implements OnInit {
  private supabase = inject(SupabaseService).client;

  // Estadisticas diarias existentes.
  fecha = this.obtenerFechaActual();
  cargando = false;
  error = '';

  facturacionDiaria = 0;
  comprasDiarias = 0;
  entradasVendidas = 0;
  productoMasVendido: { nombre: string; cantidad: number } | null = null;

  // Estadisticas semanales de visitas.
  fechaSemana = this.obtenerFechaActual();
  cargandoSemanal = false;
  errorSemanal = '';
  periodoSemanal = '';
  rankingSemanal: PeliculaVisitada[] = [];

  // Estadisticas mensuales de visitas.
  mesSeleccionado = this.obtenerMesActual();
  cargandoMensual = false;
  errorMensual = '';
  periodoMensual = '';
  rankingMensual: PeliculaVisitada[] = [];

  async ngOnInit(): Promise<void> {
    await Promise.all([
      this.cargarEstadisticas(),
      this.cargarRankingSemanal(),
      this.cargarRankingMensual()
    ]);
  }

  obtenerFechaActual(): string {
    const ahora = new Date();
    return this.formatoFechaLocal(ahora);
  }

  obtenerMesActual(): string {
    return this.obtenerFechaActual().slice(0, 7);
  }

  private formatoFechaLocal(fecha: Date): string {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  }

  private fechaValida(valor: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return false;
    }

    const fecha = new Date(`${valor}T00:00:00`);

    return (
      !Number.isNaN(fecha.getTime()) &&
      this.formatoFechaLocal(fecha) === valor
    );
  }

  private obtenerLimitesDia(fecha: string): LimitesPeriodo {
    const inicio = new Date(`${fecha}T00:00:00`);
    const fin = new Date(inicio);

    fin.setDate(fin.getDate() + 1);

    return { inicio, fin };
  }

  private obtenerLimitesSemana(fecha: string): LimitesPeriodo {
    const seleccionada = new Date(`${fecha}T00:00:00`);

    // La semana comienza el lunes.
    const diasDesdeLunes = (seleccionada.getDay() + 6) % 7;
    const inicio = new Date(seleccionada);

    inicio.setDate(inicio.getDate() - diasDesdeLunes);

    const fin = new Date(inicio);
    fin.setDate(fin.getDate() + 7);

    return { inicio, fin };
  }

  private obtenerLimitesMes(mes: string): LimitesPeriodo {
    const [anio, numeroMes] = mes.split('-').map(Number);

    const inicio = new Date(anio, numeroMes - 1, 1);
    const fin = new Date(anio, numeroMes, 1);

    return { inicio, fin };
  }

  private formatearFechaParaConsulta(fecha: Date): string {
    return fecha.toISOString();
  }

  private formatearFechaVisible(fecha: Date): string {
    return this.formatoFechaLocal(fecha).split('-').reverse().join('/');
  }

  private normalizarError(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }

    if (typeof error === 'object' && error !== null && 'message' in error) {
      return String(error.message);
    }

    return 'Error desconocido';
  }

  // ESTADISTICAS DIARIAS EXISTENTES
  async cargarEstadisticas(): Promise<void> {
    this.error = '';

    if (!this.fechaValida(this.fecha)) {
      this.error = 'Selecciona una fecha valida.';
      return;
    }

    if (this.fecha > this.obtenerFechaActual()) {
      this.error = 'No podes consultar una fecha futura.';
      return;
    }

    this.cargando = true;

    try {
      const limites = this.obtenerLimitesDia(this.fecha);
      const inicio = this.formatearFechaParaConsulta(limites.inicio);
      const fin = this.formatearFechaParaConsulta(limites.fin);

      const { data: comprasData, error: errorCompras } =
        await this.supabase
          .from('compras')
          .select('id_compra,total,estado')
          .eq('estado', 'confirmada')
          .gte('fecha_compra', inicio)
          .lt('fecha_compra', fin);

      if (errorCompras) {
        throw errorCompras;
      }

      const compras = (comprasData ?? []) as Compra[];

      this.comprasDiarias = compras.length;
      this.facturacionDiaria = compras.reduce(
        (total, compra) => total + Number(compra.total ?? 0),
        0
      );

      const idsCompras = compras.map((compra) => compra.id_compra);

      this.entradasVendidas = 0;
      this.productoMasVendido = null;

      if (idsCompras.length === 0) {
        return;
      }

      const { count, error: errorEntradas } = await this.supabase
        .from('entradas')
        .select('id_entrada', { count: 'exact', head: true })
        .in('id_compra', idsCompras);

      if (errorEntradas) {
        throw errorEntradas;
      }

      this.entradasVendidas = count ?? 0;

      const { data: detallesData, error: errorDetalles } =
        await this.supabase
          .from('detalle_compra')
          .select('cantidad,id_producto,id_compra,productos(nombre)')
          .in('id_compra', idsCompras)
          .not('id_producto', 'is', null);

      if (errorDetalles) {
        throw errorDetalles;
      }

      const detalles = (detallesData ?? []) as unknown as DetalleProducto[];
      const cantidadesPorProducto = new Map<string, number>();

      for (const detalle of detalles) {
        const relacion = Array.isArray(detalle.productos)
          ? detalle.productos[0]
          : detalle.productos;

        const nombre = relacion?.nombre?.trim() || 'Producto sin nombre';
        const cantidad = Number(detalle.cantidad ?? 0);

        cantidadesPorProducto.set(
          nombre,
          (cantidadesPorProducto.get(nombre) ?? 0) + cantidad
        );
      }

      const productosOrdenados = Array.from(
        cantidadesPorProducto.entries()
      ).sort((a, b) => b[1] - a[1]);

      if (productosOrdenados.length > 0) {
        this.productoMasVendido = {
          nombre: productosOrdenados[0][0],
          cantidad: productosOrdenados[0][1]
        };
      }
    } catch (error: unknown) {
      console.error('Error al cargar las estadisticas diarias:', error);
      this.error =
        'No se pudieron cargar las estadisticas diarias. Verifica la conexion y los permisos.';
    } finally {
      this.cargando = false;
    }
  }

  // ESTADISTICAS DE VISITAS
  async cargarRankingSemanal(): Promise<void> {
    this.errorSemanal = '';

    if (!this.fechaValida(this.fechaSemana)) {
      this.errorSemanal = 'Selecciona una fecha valida para la semana.';
      return;
    }

    if (this.fechaSemana > this.obtenerFechaActual()) {
      this.errorSemanal = 'No podes consultar una semana futura.';
      return;
    }

    this.cargandoSemanal = true;

    try {
      const limites = this.obtenerLimitesSemana(this.fechaSemana);
      const inicioConsulta = this.formatearFechaParaConsulta(limites.inicio);
      const finConsulta = this.formatearFechaParaConsulta(limites.fin);

      this.rankingSemanal = await this.obtenerRankingVisitas(
        inicioConsulta,
        finConsulta
      );

      const ultimoDia = new Date(limites.fin);
      ultimoDia.setDate(ultimoDia.getDate() - 1);

      this.periodoSemanal =
        `${this.formatearFechaVisible(limites.inicio)} - ` +
        `${this.formatearFechaVisible(ultimoDia)}`;
    } catch (error: unknown) {
      console.error('Error al cargar el ranking semanal:', error);
      this.errorSemanal =
        'No se pudo cargar el ranking semanal. Verifica los permisos de lectura de visitas.';
      this.rankingSemanal = [];
    } finally {
      this.cargandoSemanal = false;
    }
  }

  async cargarRankingMensual(): Promise<void> {
    this.errorMensual = '';

    if (!/^\d{4}-\d{2}$/.test(this.mesSeleccionado)) {
      this.errorMensual = 'Selecciona un mes valido.';
      return;
    }

    const [anio, numeroMes] = this.mesSeleccionado.split('-').map(Number);

    if (numeroMes < 1 || numeroMes > 12) {
      this.errorMensual = 'El mes seleccionado no es valido.';
      return;
    }

    if (this.mesSeleccionado > this.obtenerMesActual()) {
      this.errorMensual = 'No podes consultar un mes futuro.';
      return;
    }

    this.cargandoMensual = true;

    try {
      const limites = this.obtenerLimitesMes(this.mesSeleccionado);

      this.rankingMensual = await this.obtenerRankingVisitas(
        this.formatearFechaParaConsulta(limites.inicio),
        this.formatearFechaParaConsulta(limites.fin)
      );

      this.periodoMensual =
        `${String(numeroMes).padStart(2, '0')}/${anio}`;
    } catch (error: unknown) {
      console.error('Error al cargar el ranking mensual:', error);
      this.errorMensual =
        'No se pudo cargar el ranking mensual. Verifica los permisos de lectura de visitas.';
      this.rankingMensual = [];
    } finally {
      this.cargandoMensual = false;
    }
  }

  private async obtenerRankingVisitas(
    inicio: string,
    fin: string
  ): Promise<PeliculaVisitada[]> {
    const { data: visitasData, error: errorVisitas } = await this.supabase
      .from('visitas_pelicula')
      .select('id_pelicula')
      .gte('fecha_hora', inicio)
      .lt('fecha_hora', fin);

    if (errorVisitas) {
      throw errorVisitas;
    }

    const visitas = (visitasData ?? []) as VisitaPelicula[];
    const conteoPorPelicula = new Map<number, number>();

    for (const visita of visitas) {
      const idPelicula = Number(visita.id_pelicula);

      if (!Number.isInteger(idPelicula)) {
        continue;
      }

      conteoPorPelicula.set(
        idPelicula,
        (conteoPorPelicula.get(idPelicula) ?? 0) + 1
      );
    }

    const idsPeliculas = Array.from(conteoPorPelicula.keys());

    if (idsPeliculas.length === 0) {
      return [];
    }

    const { data: peliculasData, error: errorPeliculas } =
      await this.supabase
        .from('peliculas')
        .select('id_pelicula,titulo,imagen')
        .in('id_pelicula', idsPeliculas);

    if (errorPeliculas) {
      throw errorPeliculas;
    }

    const peliculas = (peliculasData ?? []) as PeliculaDatos[];

    const peliculasPorId = new Map<number, PeliculaDatos>();

    for (const pelicula of peliculas) {
      peliculasPorId.set(Number(pelicula.id_pelicula), pelicula);
    }

    const ranking: PeliculaVisitada[] = idsPeliculas.map((idPelicula) => {
      const pelicula = peliculasPorId.get(idPelicula);

      return {
        id_pelicula: idPelicula,
        titulo: pelicula?.titulo?.trim() || `Pelicula ${idPelicula}`,
        imagen: pelicula?.imagen ?? null,
        visitas: conteoPorPelicula.get(idPelicula) ?? 0
      };
    });

    return ranking.sort(
      (a, b) =>
        b.visitas - a.visitas ||
        a.titulo.localeCompare(b.titulo, 'es')
    );
  }

  // EXPORTAR A PDF
  exportarPDF(): void {
    const documento = new jsPDF();

    documento.setFontSize(17);
    documento.text('Estadisticas del cine', 14, 18);

    documento.setFontSize(10);
    documento.text(`Fecha del informe: ${this.obtenerFechaActual()}`, 14, 26);
    documento.text(`Dia consultado: ${this.fecha}`, 14, 32);

    documento.setFontSize(12);
    documento.text('Resumen diario', 14, 43);

    documento.setFontSize(10);

    const resumen = [
      `Facturacion: $${this.facturacionDiaria.toLocaleString('es-AR')}`,
      `Compras confirmadas: ${this.comprasDiarias}`,
      `Entradas vendidas: ${this.entradasVendidas}`,
      `Producto mas vendido: ${this.productoMasVendido?.nombre ?? 'Sin ventas'}`,
      `Cantidad del producto: ${this.productoMasVendido?.cantidad ?? 0}`
    ];

    let y = 50;

    for (const linea of resumen) {
      documento.text(linea, 14, y);
      y += 6;
    }

    y += 5;

    y = this.agregarRankingPDF(
      documento,
      `Peliculas mas vistas - Semana (${this.periodoSemanal || 'sin datos'})`,
      this.rankingSemanal,
      y
    );

    y = this.agregarRankingPDF(
      documento,
      `Peliculas mas vistas - Mes (${this.periodoMensual || 'sin datos'})`,
      this.rankingMensual,
      y
    );

    documento.save(`estadisticas-cine-${this.obtenerFechaActual()}.pdf`);
  }

  private agregarRankingPDF(
    documento: jsPDF,
    titulo: string,
    ranking: PeliculaVisitada[],
    posicionY: number
  ): number {
    let y = posicionY;

    if (y > 260) {
      documento.addPage();
      y = 20;
    }

    documento.setFontSize(12);
    documento.text(titulo, 14, y);
    y += 8;

    documento.setFontSize(9);

    if (ranking.length === 0) {
      documento.text('No hay visitas registradas en este periodo.', 14, y);
      return y + 10;
    }

    documento.setFont('helvetica', 'bold');
    documento.text('Pelicula', 14, y);
    documento.text('Visitas', 180, y, { align: 'right' });
    documento.setFont('helvetica', 'normal');
    y += 6;

    ranking.forEach((pelicula, indice) => {
      const lineas = documento.splitTextToSize(
        `${indice + 1}. ${pelicula.titulo}`,
        155
      ) as string[];

      const alto = Math.max(5, lineas.length * 4.5);

      if (y + alto > 280) {
        documento.addPage();
        y = 20;
      }

      documento.text(lineas, 14, y);
      documento.text(String(pelicula.visitas), 180, y, { align: 'right' });

      y += alto + 2;
    });

    return y + 8;
  }

  // =====================================================
  // EXPORTAR A EXCEL
  // =====================================================

  exportarExcel(): void {
    const libro = XLSX.utils.book_new();

    const resumen = [
      { Indicador: 'Fecha consultada', Valor: this.fecha },
      { Indicador: 'Facturacion diaria', Valor: this.facturacionDiaria },
      { Indicador: 'Compras confirmadas', Valor: this.comprasDiarias },
      { Indicador: 'Entradas vendidas', Valor: this.entradasVendidas },
      {
        Indicador: 'Producto mas vendido',
        Valor: this.productoMasVendido?.nombre ?? 'Sin ventas'
      },
      {
        Indicador: 'Cantidad del producto mas vendido',
        Valor: this.productoMasVendido?.cantidad ?? 0
      },
      { Indicador: 'Periodo semanal', Valor: this.periodoSemanal || 'Sin datos' },
      { Indicador: 'Periodo mensual', Valor: this.periodoMensual || 'Sin datos' }
    ];

    const hojaResumen = XLSX.utils.json_to_sheet(resumen);
    XLSX.utils.book_append_sheet(libro, hojaResumen, 'Resumen');

    const filasSemanales = this.crearFilasRanking(this.rankingSemanal);
    const hojaSemanal = XLSX.utils.json_to_sheet(filasSemanales, {
      header: ['Puesto', 'ID pelicula', 'Pelicula', 'Visitas']
    });

    XLSX.utils.book_append_sheet(libro, hojaSemanal, 'Ranking semanal');

    const filasMensuales = this.crearFilasRanking(this.rankingMensual);
    const hojaMensual = XLSX.utils.json_to_sheet(filasMensuales, {
      header: ['Puesto', 'ID pelicula', 'Pelicula', 'Visitas']
    });

    XLSX.utils.book_append_sheet(libro, hojaMensual, 'Ranking mensual');

    XLSX.writeFile(
      libro,
      `estadisticas-cine-${this.obtenerFechaActual()}.xlsx`
    );
  }

  private crearFilasRanking(
    ranking: PeliculaVisitada[]
  ): {
    Puesto: number;
    'ID pelicula': number;
    Pelicula: string;
    Visitas: number;
  }[] {
    return ranking.map((pelicula, indice) => ({
      Puesto: indice + 1,
      'ID pelicula': pelicula.id_pelicula,
      Pelicula: pelicula.titulo,
      Visitas: pelicula.visitas
    }));
  }
}
