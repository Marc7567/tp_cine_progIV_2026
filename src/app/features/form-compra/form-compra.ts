import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormGroup, FormControl, Validators } from '@angular/forms';
import { PeliculaService } from '../../core/services/pelicula.service.js';
import { FuncionesService } from '../../core/services/funciones.service.js';
import { ButacasService } from '../../core/services/butacas.service.js';
import { CandyBarService } from '../../core/services/candyBar-service.js';
import { AuthService } from '../../core/services/auth.service.js';
import { ResumenCompra } from '../resumen-compra/resumen-compra.js';

@Component({
  imports: [ReactiveFormsModule, ResumenCompra],
  selector: 'app-form-compra',
  styleUrl: './form-compra.css',
  templateUrl: './form-compra.html',
})
export class FormCompra {
  private readonly route = inject(ActivatedRoute);
  private readonly peliculaService = inject(PeliculaService);
  private readonly funcionesService = inject(FuncionesService);
  private readonly butacasService = inject(ButacasService);
  private readonly candyBarService = inject(CandyBarService);
  private readonly authService = inject(AuthService);

  funcion = signal<any | null>(null);
  butaca = signal<any | null>(null);
  butacas = signal<any[]>([]);
  cargando = signal(true);
  mostrarCandyBar = signal(false);
  mostrarResumen = signal(false);
  errorEdad = signal('');
  readonly fechaMaxima = new Date().toISOString().slice(0, 10);

  productosComprados = this.candyBarService.productosSeleccionados;
  combosComprados = this.candyBarService.combosSeleccionados;

  formularioCompra = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(60)] }),
    apellido: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(60)] }),
    dni: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{7,8}$/)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    fechaNacimiento: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    adultoAcompanante: new FormControl(false, { nonNullable: true }),
  });

  pelicula = computed(() => {
    const funcionActual = this.funcion();
    return funcionActual
      ? this.peliculaService.peliculas().find(pelicula => pelicula.id_pelicula === funcionActual.id_pelicula)
      : undefined;
  });

  totalCandyBar = computed(() => {
    const productos = this.productosComprados().reduce((total, seleccionado) => total + seleccionado.producto.precio * seleccionado.cantidad, 0);
    const combos = this.combosComprados().reduce((total, seleccionado) => total + seleccionado.combo.precio * seleccionado.cantidad, 0);
    return productos + combos;
  });

  constructor() { this.cargarDatos(); }

  private async cargarDatos(): Promise<void> {
    const idFuncion = Number(this.route.snapshot.paramMap.get('idFuncion'));
    const idButaca = Number(this.route.snapshot.paramMap.get('idButaca'));
    if (!Number.isSafeInteger(idFuncion) || idFuncion <= 0 || !Number.isSafeInteger(idButaca) || idButaca <= 0) {
      this.cargando.set(false);
      return;
    }

    const funcion = await this.funcionesService.obtenerFuncionPorId(idFuncion);
    if (!funcion) { this.cargando.set(false); return; }
    this.funcion.set(funcion);
    await this.butacasService.cargarButacasPorFuncion(funcion.id_funcion, funcion.id_sala);

    let ids = this.butacasService.seleccionadas();
    if (!ids.length) ids = [idButaca];
    this.butacasService.fijarSeleccion(ids);
    const seleccionadas = this.butacasService.butacas().filter(b => this.butacasService.seleccionadas().includes(b.id_butaca) && !b.ocupada);
    if (!seleccionadas.length) {
      this.butacasService.limpiarSeleccion();
      this.cargando.set(false);
      return;
    }
    this.butacas.set(seleccionadas);
    this.butaca.set(seleccionadas[0]);

    const usuario = this.authService.currentUserData();
    if (usuario) {
      this.formularioCompra.patchValue({
        nombre: usuario.nombre ?? '',
        apellido: usuario.apellido ?? '',
        email: usuario.email ?? '',
        fechaNacimiento: usuario.fecha_nacimiento ?? '',
      });
    }
    this.cargando.set(false);
  }

  irResumenCompra(): void {
    this.errorEdad.set('');
    if (this.formularioCompra.invalid) {
      this.formularioCompra.markAllAsTouched();
      return;
    }
    const fechaTexto = this.formularioCompra.controls.fechaNacimiento.value;
    const fecha = new Date(`${fechaTexto}T00:00:00`);
    if (Number.isNaN(fecha.getTime()) || fechaTexto > new Date().toISOString().slice(0, 10)) {
      this.errorEdad.set('Ingresa una fecha de nacimiento valida que no sea futura.');
      return;
    }
    const peliculaActual = this.pelicula();
    if (peliculaActual) {
      const edad = this.calcularEdad(fecha);
      if (edad < Number(peliculaActual.edad_minima ?? 0)) {
        this.errorEdad.set(`La clasificacion de esta pelicula requiere ${peliculaActual.edad_minima} años como minimo.`);
        return;
      }
      if (edad < 18 && Number(peliculaActual.edad_minima ?? 0) >= 13 && !this.formularioCompra.controls.adultoAcompanante.value) {
        this.errorEdad.set('Para esta pelicula, un menor debe declarar que asistira acompañado por un adulto responsable.');
        return;
      }
    }
    this.mostrarResumen.set(true);
  }

  private calcularEdad(fecha: Date): number {
    const hoy = new Date();
    let edad = hoy.getFullYear() - fecha.getFullYear();
    if (hoy.getMonth() < fecha.getMonth() || (hoy.getMonth() === fecha.getMonth() && hoy.getDate() < fecha.getDate())) edad--;
    return edad;
  }
}
