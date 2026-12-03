import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Funcion } from '../../core/models/funcion.interface.js';
import { PeliculaService } from '../../core/services/pelicula.service.js';
import { FuncionesService } from '../../core/services/funciones.service.js';
import { ButacasService } from '../../core/services/butacas.service.js';
import { AuthService } from '../../core/services/auth.service.js';
import { FechaEstrenoPipe } from '../../shared/pipes/fecha-estreno.pipe.js';
import { HoraPipe } from '../../shared/pipes/hora.pipe.js';

@Component({
  selector: 'app-compra-entrada',
  imports: [FechaEstrenoPipe, HoraPipe, RouterLink],
  templateUrl: './compra-entrada.html',
  styleUrl: './compra-entrada.css',
})
export class CompraEntrada {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly peliculaService = inject(PeliculaService);
  private readonly funcionesService = inject(FuncionesService);
  private readonly butacasService = inject(ButacasService);
  readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  funcion = signal<Funcion | null>(null);
  butacas = this.butacasService.butacas;
  butacasSeleccionadas = this.butacasService.seleccionadas;
  butacaSeleccionada = computed(() => this.butacasSeleccionadas()[0] ?? null);
  mensajeEdad = signal<string | null>(null);
  ContinuarCompraEdad = signal(true);
  cargando = signal(true);
  ventaNoDisponible = signal(false);

  pelicula = computed(() => {
    const funcionActual = this.funcion();
    return funcionActual
      ? this.peliculaService.peliculas().find(pelicula => pelicula.id_pelicula === funcionActual.id_pelicula)
      : undefined;
  });

  filasButacas = computed(() => {
    // Mapear la estructura de la sala conserva los pasillos de cada fila.
    const filas = new Map<string, any[]>();
    for (const butaca of this.butacas()) {
      const fila = String(butaca.fila);
      const existente = filas.get(fila) ?? [];
      existente.push(butaca);
      filas.set(fila, existente);
    }
    return [...filas.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fila, asientos]) => ({ fila, butacas: asientos.sort((a, b) => a.columna - b.columna) }));
  });

  butacasSeleccionadasDatos = computed(() => {
    const ids = new Set(this.butacasSeleccionadas());
    return this.butacas().filter(butaca => ids.has(butaca.id_butaca));
  });
  butacaSeleccionadaDatos = computed(() => this.butacasSeleccionadasDatos()[0] ?? null);
  butacasDisponibles = computed(() => this.butacas().filter(butaca => !butaca.ocupada).length);

  constructor() {
    this.cargarDatos();
    this.destroyRef.onDestroy(() => this.butacasService.detenerActualizacionRealTime());
  }

  private async cargarDatos(): Promise<void> {
    const idFuncion = Number(this.route.snapshot.paramMap.get('idFuncion'));
    if (!Number.isSafeInteger(idFuncion) || idFuncion <= 0) {
      this.cargando.set(false);
      return;
    }
    const funcion = await this.funcionesService.obtenerFuncionPorId(idFuncion);
    if (!funcion) { this.cargando.set(false); return; }
    this.funcion.set(funcion);
    if (funcion.puede_comprar === false) {
      this.ventaNoDisponible.set(true);
      this.cargando.set(false);
      return;
    }

    await this.butacasService.cargarButacasPorFuncion(funcion.id_funcion, funcion.id_sala);
    const idOfrecida = Number(this.route.snapshot.queryParamMap.get('butaca'));
    if (Number.isSafeInteger(idOfrecida) && idOfrecida > 0) {
      this.butacasService.fijarSeleccion([idOfrecida]);
    }
    this.butacasService.ActualizacionRealTime(funcion.id_funcion, funcion.id_sala);
    this.verificarEdad();
    this.cargando.set(false);
  }

  private verificarEdad(): void {
    const usuario = this.authService.currentUserData();
    const peliculaActual = this.pelicula();
    if (!peliculaActual) {
      this.ContinuarCompraEdad.set(false);
      this.mensajeEdad.set('No se pudo obtener la pelicula.');
      return;
    }
    if (!usuario) {
      this.ContinuarCompraEdad.set(true);
      this.mensajeEdad.set('Antes de pagar te pediremos la fecha de nacimiento y, si corresponde, los datos del adulto responsable.');
      return;
    }
    const fechaNacimiento = new Date(`${usuario.fecha_nacimiento}T00:00:00`);
    if (Number.isNaN(fechaNacimiento.getTime())) {
      this.ContinuarCompraEdad.set(false);
      this.mensajeEdad.set('No se pudo validar la fecha de nacimiento del perfil.');
      return;
    }
    const hoy = new Date();
    let edad = hoy.getFullYear() - fechaNacimiento.getFullYear();
    if (hoy.getMonth() < fechaNacimiento.getMonth() ||
      (hoy.getMonth() === fechaNacimiento.getMonth() && hoy.getDate() < fechaNacimiento.getDate())) edad--;

    if (edad < peliculaActual.edad_minima) {
      this.ContinuarCompraEdad.set(false);
      this.mensajeEdad.set(`La clasificacion de esta pelicula requiere ${peliculaActual.edad_minima} años como minimo.`);
      return;
    }
    this.ContinuarCompraEdad.set(true);
    this.mensajeEdad.set(edad < 18 && peliculaActual.edad_minima >= 13
      ? 'Aviso: si sos menor de 18 años, la compra debe indicar un adulto responsable acompañante.'
      : null);
  }

  seleccionarButaca(idButaca: number): void {
    const butaca = this.butacas().find(item => item.id_butaca === idButaca);
    if (!butaca || butaca.ocupada) return;
    const seleccionadas = this.butacasSeleccionadas();
    if (!seleccionadas.includes(idButaca) && seleccionadas.length >= 8) {
      this.mensajeEdad.set('Podes seleccionar hasta 8 butacas por compra.');
      return;
    }
    this.butacasService.alternarSeleccion(idButaca);
    this.verificarEdad();
  }

  irCandyBar(): void {
    const funcionActual = this.funcion();
    const ids = this.butacasSeleccionadas();
    if (!funcionActual || !ids.length || !this.ContinuarCompraEdad()) return;
    this.router.navigate(['/candy-bar', funcionActual.id_funcion, ids[0]]);
  }

  irListaEspera(): void {
    const funcionActual = this.funcion();
    if (funcionActual) void this.router.navigate(['/lista-espera', funcionActual.id_funcion]);
  }

  volver(): void { void this.router.navigate(['/home']); }
}
