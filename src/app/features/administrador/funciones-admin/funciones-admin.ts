import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatosFuncionAdmin, FuncionAdmin, FuncionesAdminService, PeliculaFuncionAdmin, SalaFuncionAdmin } from '../../../core/services/services-admin/funciones-admin.service.js';

@Component({
  selector: 'app-funciones-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './funciones-admin.html',
  styleUrl: './funciones-admin.css'
})
export class FuncionesAdmin implements OnInit {
  private readonly servicio = inject(FuncionesAdminService);

  funciones: FuncionAdmin[] = [];
  peliculas: PeliculaFuncionAdmin[] = [];
  salas: SalaFuncionAdmin[] = [];

  cargando = false;
  guardando = false;
  mostrarFormulario = false;
  error = '';
  mensaje = '';

  idFuncionEditando: number | null = null;

  formulario: DatosFuncionAdmin = this.formularioVacio();

  ngOnInit(): void {
    void this.inicializar();
  }

  private formularioVacio(): DatosFuncionAdmin {
    return {
      id_pelicula: 0,
      id_sala: 0,
      fecha: '',
      hora_inicio: '18:00',
      hora_fin: '20:00',
      modalidad: '2D',
      idioma: 'español',
      precio_base: 0,
      precio_preventa: null,
      activa: true
    };
  }

  async inicializar(): Promise<void> {
    this.cargando = true;
    this.error = '';

    try {
      const [funciones, peliculas, salas] = await Promise.all([
        this.servicio.listarFunciones(),
        this.servicio.listarPeliculas(),
        this.servicio.listarSalas()
      ]);

      this.funciones = funciones;
      this.peliculas = peliculas;
      this.salas = salas;
    } catch (error: unknown) {
      this.error = this.mensajeError(error);
    } finally {
      this.cargando = false;
    }
  }

  nuevaFuncion(): void {
    this.error = '';
    this.mensaje = '';
    this.idFuncionEditando = null;
    this.formulario = this.formularioVacio();
    this.mostrarFormulario = true;
  }

  editarFuncion(funcion: FuncionAdmin): void {
    this.error = '';
    this.mensaje = '';
    this.idFuncionEditando = funcion.id_funcion;

    this.formulario = {
      id_pelicula: funcion.id_pelicula,
      id_sala: funcion.id_sala,
      fecha: funcion.fecha,
      hora_inicio: funcion.hora_inicio.slice(0, 5),
      hora_fin: funcion.hora_fin.slice(0, 5),
      modalidad: funcion.modalidad,
      idioma: funcion.idioma,
      precio_base: Number(funcion.precio_base),
      precio_preventa:
        funcion.precio_preventa === null
          ? null
          : Number(funcion.precio_preventa),
      activa: funcion.activa
    };

    this.mostrarFormulario = true;
  }

  cancelarFormulario(): void {
    this.mostrarFormulario = false;
    this.idFuncionEditando = null;
    this.formulario = this.formularioVacio();
    this.error = '';
  }

  async guardarFuncion(): Promise<void> {
    this.error = '';
    this.mensaje = '';

    if (!this.formulario.id_pelicula || !this.formulario.id_sala) {
      this.error = 'Selecciona una pelicula y una sala.';
      return;
    }

    if (
      !this.formulario.fecha ||
      !this.formulario.hora_inicio ||
      !this.formulario.hora_fin
    ) {
      this.error = 'Completa la fecha y los horarios.';
      return;
    }

    if (this.formulario.hora_fin <= this.formulario.hora_inicio) {
      this.error = 'La hora de finalizacion debe ser posterior al inicio.';
      return;
    }

    this.guardando = true;

    try {
      const datos: DatosFuncionAdmin = {
        ...this.formulario,
        id_pelicula: Number(this.formulario.id_pelicula),
        id_sala: Number(this.formulario.id_sala),
        precio_base: Number(this.formulario.precio_base),
        precio_preventa:
          this.formulario.precio_preventa === null ||
            this.formulario.precio_preventa === ('' as unknown as number)
            ? null
            : Number(this.formulario.precio_preventa)
      };

      if (this.idFuncionEditando !== null) {
        await this.servicio.actualizarFuncion(this.idFuncionEditando, datos);
        this.mensaje = 'La funcion se actualizo correctamente.';
      } else {
        await this.servicio.crearFuncion(datos);
        this.mensaje = 'La funcion se creo correctamente.';
      }

      this.mostrarFormulario = false;
      this.idFuncionEditando = null;
      this.formulario = this.formularioVacio();
      await this.inicializar();
    } catch (error: unknown) {
      this.error = this.mensajeError(error);
    } finally {
      this.guardando = false;
    }
  }

  async desactivarFuncion(funcion: FuncionAdmin): Promise<void> {
    this.error = '';
    this.mensaje = '';

    if (!funcion.activa) {
      this.error = 'Esta funcion ya esta desactivada.';
      return;
    }

    try {
      await this.servicio.desactivarFuncion(funcion.id_funcion);
      this.mensaje = 'La funcion se desactivo correctamente.';
      await this.inicializar();
    } catch (error: unknown) {
      this.error = this.mensajeError(error);
    }
  }

  nombrePelicula(id: number): string {
    return this.peliculas.find(p => p.id_pelicula === id)?.titulo
      ?? `Pelicula #${id}`;
  }

  nombreSala(id: number): string {
    const sala = this.salas.find(s => s.id_sala === id);
    return sala ? `Sala ${sala.numero}${sala.nombre ? ' - ' + sala.nombre : ''}` : `Sala #${id}`;
  }

  private mensajeError(error: unknown): string {
    return error instanceof Error
      ? error.message
      : 'Ocurrio un error inesperado.';
  }

  get salasDisponibles(): SalaFuncionAdmin[] {
    const disponibles = this.salas.filter(sala => sala.activa);

    // Al editar, conservar la sala actual aunque haya sido desactivada.
    if (this.idFuncionEditando !== null) {
      const idSalaActual = this.formulario.id_sala;

      const salaActual = this.salas.find(
        sala => sala.id_sala === idSalaActual
      );

      if (salaActual && !salaActual.activa) {
        return [...disponibles, salaActual].sort(
          (a, b) => a.numero - b.numero
        );
      }
    }

    return disponibles;
  }
}
