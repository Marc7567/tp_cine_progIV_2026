import { Component, input, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CompraService } from '../../core/services/compra.service.js';
import { SupabaseService } from '../../core/services/supabase.service.js';
import { AuthService } from '../../core/services/auth.service.js';

@Component({
  imports: [],
  selector: 'app-resumen-compra',
  styleUrl: './resumen-compra.css',
  templateUrl: './resumen-compra.html',
})
export class ResumenCompra implements OnInit {
  private readonly router = inject(Router);
  private readonly compraService = inject(CompraService);
  private readonly supabase = inject(SupabaseService).client;
  private readonly authService = inject(AuthService);

  funcion = input<any>();
  pelicula = input<any>();
  butaca = input<any>();
  butacas = input<any[]>([]);
  comprador = input<any>();
  productos = input<any[]>([]);
  combos = input<any[]>([]);
  totalCandyBar = input<number>(0);

  esPrimeraCompra = signal(false);
  porcentajePrimeraCompra = signal(20);
  codigoCupon = signal('');
  codigoCuponAplicado = signal('');
  porcentajeCupon = signal(0);
  mensajeCupon = signal('');
  cargandoCupon = signal(false);

  butacasMostrar = computed(() => {
    const lista = this.butacas();
    return lista.length ? lista : (this.butaca() ? [this.butaca()] : []);
  });

  precioEntrada = computed(() => {
    const funcion = this.funcion();
    return Number(funcion?.precio_venta ?? funcion?.precio_preventa ?? funcion?.precio_base ?? 0);
  });

  entradasIncluidasEnCombos = computed(() => this.combos().reduce(
    (total, item) => total + Math.max(0, Number(item?.combo?.cantidad_entradas ?? 0)) * Math.max(0, Number(item?.cantidad ?? 0)),
    0
  ));

  combosSuperanButacas = computed(() => this.entradasIncluidasEnCombos() > this.butacasMostrar().length);

  precioButacaResumen(butaca: any, indice: number): number {
    const adicional = Number(butaca?.precio_extra ?? 0);
    return indice < this.entradasIncluidasEnCombos() ? adicional : this.precioEntrada() + adicional;
  }

  butacaIncluidaEnCombo(indice: number): boolean {
    return indice < this.entradasIncluidasEnCombos();
  }

  totalCompra = computed(() => {
    const extras = this.butacasMostrar().reduce((total, butaca) => total + Number(butaca?.precio_extra ?? 0), 0);
    const entradasConPrecio = Math.max(this.butacasMostrar().length - this.entradasIncluidasEnCombos(), 0);
    return this.redondear(this.precioEntrada() * entradasConPrecio + extras + this.totalCandyBar());
  });

  descuentoPrimeraCompra = computed(() => this.esPrimeraCompra()
    ? this.redondear(this.totalCompra() * this.porcentajePrimeraCompra() / 100)
    : 0);

  descuentoCupon = computed(() => this.codigoCuponAplicado()
    ? this.redondear(Math.max(this.totalCompra() - this.descuentoPrimeraCompra(), 0) * this.porcentajeCupon() / 100)
    : 0);

  totalFinal = computed(() => this.redondear(Math.max(this.totalCompra() - this.descuentoPrimeraCompra() - this.descuentoCupon(), 0)));

  async ngOnInit(): Promise<void> {
    const [primeraCompra, configuracion] = await Promise.all([
      this.compraService.verificarPrimeraCompra(),
      this.cargarPorcentajePrimeraCompra(),
    ]);
    this.esPrimeraCompra.set(primeraCompra);
    this.porcentajePrimeraCompra.set(configuracion);
  }

  private async cargarPorcentajePrimeraCompra(): Promise<number> {
    const { data, error } = await this.supabase.from('configuracion_descuentos')
      .select('porcentaje_primera_compra').order('actualizado_en', { ascending: false }).limit(1).maybeSingle();
    if (error || !data) return 20;
    const porcentaje = Number(data.porcentaje_primera_compra);
    return Number.isFinite(porcentaje) && porcentaje >= 0 && porcentaje <= 100 ? porcentaje : 20;
  }

  async aplicarCupon(): Promise<void> {
    const codigo = this.codigoCupon().trim().toUpperCase();
    this.mensajeCupon.set('');
    this.codigoCuponAplicado.set('');
    this.porcentajeCupon.set(0);
    if (!codigo) {
      this.mensajeCupon.set('Ingresa el codigo del cupon.');
      return;
    }
    if (!this.authService.currentUserData() || this.authService.currentUserData()?.rol !== 'cliente') {
      this.mensajeCupon.set('Los cupones estan disponibles para usuarios registrados que cumplan la edad minima.');
      return;
    }
    const fechaNacimiento = String(this.comprador()?.fechaNacimiento ?? this.authService.currentUserData()?.fecha_nacimiento ?? '');
    const edad = this.calcularEdad(fechaNacimiento);
    if (edad < 0) { this.mensajeCupon.set('No se pudo validar tu fecha de nacimiento.'); return; }
    this.cargandoCupon.set(true);
    try {
      const hoy = new Date().toISOString().slice(0, 10);
      const { data, error } = await this.supabase.from('cupones').select('codigo,porcentaje_descuento,edad_minima,fecha_inicio,fecha_fin,activo')
        .ilike('codigo', codigo).eq('activo', true).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) { this.mensajeCupon.set('El cupon no existe o esta desactivado.'); return; }
      if (edad < Number(data.edad_minima ?? 0)) { this.mensajeCupon.set(`El cupon requiere una edad minima de ${data.edad_minima} años.`); return; }
      if (data.fecha_inicio && hoy < data.fecha_inicio) { this.mensajeCupon.set('El cupon todavia no esta vigente.'); return; }
      if (data.fecha_fin && hoy > data.fecha_fin) { this.mensajeCupon.set('El cupon ya vencio.'); return; }
      const porcentaje = Number(data.porcentaje_descuento);
      if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje > 100) { this.mensajeCupon.set('El porcentaje del cupon no es valido.'); return; }
      this.codigoCuponAplicado.set(String(data.codigo).toUpperCase());
      this.porcentajeCupon.set(porcentaje);
      this.mensajeCupon.set(`Cupon aplicado: ${porcentaje}% de descuento.`);
    } catch (e: unknown) {
      this.mensajeCupon.set(e instanceof Error ? `No se pudo validar el cupon: ${e.message}` : 'No se pudo validar el cupon.');
    } finally { this.cargandoCupon.set(false); }
  }

  quitarCupon(): void {
    this.codigoCuponAplicado.set('');
    this.porcentajeCupon.set(0);
    this.mensajeCupon.set('Se quito el cupon aplicado.');
  }

  continuarAlPago(): void {
    const funcionActual = this.funcion();
    const peliculaActual = this.pelicula();
    const butacasActuales = this.butacasMostrar();
    const compradorActual = this.comprador();
    if (!funcionActual || !peliculaActual || !butacasActuales.length || !compradorActual || this.combosSuperanButacas()) return;

    this.compraService.guardarCompra({
      funcion: funcionActual,
      pelicula: peliculaActual,
      butaca: butacasActuales[0],
      butacas: butacasActuales,
      comprador: {
        nombre: compradorActual.nombre,
        apellido: compradorActual.apellido,
        dni: compradorActual.dni,
        email: compradorActual.email,
        fechaNacimiento: compradorActual.fechaNacimiento,
        adultoAcompanante: compradorActual.adultoAcompanante,
      },
      productos: this.productos(),
      combos: this.combos(),
      totalCandyBar: this.totalCandyBar(),
      totalCompra: this.totalFinal(),
      codigoCupon: this.codigoCuponAplicado(),
    });
    void this.router.navigate(['/metodo-pago'], { queryParams: { total: this.totalFinal() } });
  }

  cancelar(): void {
    const funcionActual = this.funcion();
    if (funcionActual) void this.router.navigate(['/compra-entrada', funcionActual.id_funcion]);
  }

  private calcularEdad(fechaTexto: string): number {
    const fecha = new Date(`${fechaTexto}T00:00:00`);
    if (!fechaTexto || Number.isNaN(fecha.getTime()) || fecha > new Date()) return -1;
    const hoy = new Date();
    let edad = hoy.getFullYear() - fecha.getFullYear();
    if (hoy.getMonth() < fecha.getMonth() || (hoy.getMonth() === fecha.getMonth() && hoy.getDate() < fecha.getDate())) edad--;
    return edad;
  }

  private redondear(valor: number): number { return Math.round((valor + Number.EPSILON) * 100) / 100; }
}
