import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { pelicula } from '../../../core/models/pelicula.interface.js';
import { PeliculaService } from '../../../core/services/pelicula.service.js';

interface Genero {
    id_genero: number;
    nombre: string;
}

interface FormularioPelicula {
    titulo: string;
    imagen: string;
    sinopsis: string;
    duracion_minutos: number;
    fecha_estreno: string;
    edad_minima: number;
    disponible_principal: boolean;
    activa: boolean;
}

@Component({
    selector: 'app-peliculas-admin',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule],
    templateUrl: './peliculas-admin.html',
    styleUrl: './peliculas-admin.css'
})
export class PeliculasAdmin {
    private readonly fb = inject(FormBuilder);
    private readonly peliculaService = inject(PeliculaService);

    readonly peliculas = this.peliculaService.peliculas;
    readonly cargando = this.peliculaService.cargando;

    readonly generos = signal<Genero[]>([]);
    readonly generosSeleccionados = signal<number[]>([]);
    readonly peliculaEditando = signal<number | null>(null);
    readonly mostrarFormulario = signal(false);
    readonly guardando = signal(false);
    readonly error = signal('');
    readonly mensaje = signal('');

    readonly peliculaForm = this.fb.group({
        titulo: ['', [
            Validators.required,
            Validators.minLength(1),
            Validators.maxLength(100)
        ]],
        imagen: ['', [
            Validators.pattern(/^$|https?:\/\/.+/i)
        ]],
        sinopsis: ['', [
            Validators.maxLength(2000)
        ]],
        duracion_minutos: [90, [
            Validators.required,
            Validators.min(1),
            Validators.pattern(/^[0-9]+$/)
        ]],
        fecha_estreno: ['', Validators.required],
        edad_minima: [0, [
            Validators.required,
            Validators.min(0),
            Validators.max(18),
            Validators.pattern(/^[0-9]+$/)
        ]],
        disponible_principal: [true, Validators.required],
        activa: [true, Validators.required]
    });

    constructor() {
        void this.cargarGeneros();
    }

    private async cargarGeneros(): Promise<void> {
        try {
            this.generos.set(await this.peliculaService.obtenerGeneros());
        } catch (error: unknown) {
            this.error.set(this.mensajeError(error));
        }
    }

    abrirFormulario(): void {
        this.peliculaForm.reset({
            titulo: '',
            imagen: '',
            sinopsis: '',
            duracion_minutos: null,
            fecha_estreno: '',
            edad_minima: null,
            disponible_principal: false,
            activa: false
        });

        this.generosSeleccionados.set([]);
        this.peliculaEditando.set(null);
        this.error.set('');
        this.mensaje.set('');
        this.mostrarFormulario.set(true);
    }

    editarPelicula(peliculaActual: pelicula): void {
        this.peliculaForm.reset({
            titulo: peliculaActual.titulo,
            imagen: peliculaActual.imagen ?? '',
            sinopsis: peliculaActual.sinopsis ?? '',
            duracion_minutos: peliculaActual.duracion_minutos,
            fecha_estreno: peliculaActual.fecha_estreno,
            edad_minima: peliculaActual.edad_minima,
            disponible_principal: peliculaActual.disponible_principal,
            activa: peliculaActual.activa
        });

        const ids = this.generos()
            .filter((genero) =>
                peliculaActual.generos.includes(genero.nombre)
            )
            .map((genero) => genero.id_genero);

        this.generosSeleccionados.set(ids);
        this.peliculaEditando.set(peliculaActual.id_pelicula);
        this.error.set('');
        this.mensaje.set('');
        this.mostrarFormulario.set(true);
    }

    cambiarGenero(id: number, seleccionado: boolean): void {
        this.generosSeleccionados.update((ids) => {
            if (seleccionado) {
                return ids.includes(id) ? ids : [...ids, id];
            }

            return ids.filter((actual) => actual !== id);
        });
    }

    cambiarGeneroDesdeEvento(id: number, evento: Event): void {
        const elemento = evento.target;

        if (elemento instanceof HTMLInputElement) {
            this.cambiarGenero(id, elemento.checked);
        }
    }

    generoSeleccionado(id: number): boolean {
        return this.generosSeleccionados().includes(id);
    }

    cancelarEdicion(): void {
        this.mostrarFormulario.set(false);
        this.error.set('');
    }

    async guardarPelicula(): Promise<void> {
        this.error.set('');
        this.mensaje.set('');

        if (this.peliculaForm.invalid) {
            this.peliculaForm.markAllAsTouched();
            this.error.set('Revisa los campos del formulario.');
            return;
        }

        const valores = this.peliculaForm.getRawValue();

        const datos: FormularioPelicula = {
            titulo: (valores.titulo ?? '').trim(),
            imagen: (valores.imagen ?? '').trim(),
            sinopsis: (valores.sinopsis ?? '').trim(),
            duracion_minutos: Number(valores.duracion_minutos),
            fecha_estreno: valores.fecha_estreno ?? '',
            edad_minima: Number(valores.edad_minima),
            disponible_principal: valores.disponible_principal ?? false,
            activa: valores.activa ?? false
        };

        if (!datos.titulo) {
            this.peliculaForm.controls.titulo.setErrors({
                required: true
            });
            this.peliculaForm.controls.titulo.markAsTouched();
            this.error.set('El titulo es obligatorio.');
            return;
        }

        if (datos.imagen) {
            try {
                const url = new URL(datos.imagen);

                if (url.protocol !== 'https:' && url.protocol !== 'http:') {
                    this.error.set('La imagen debe tener una URL HTTP o HTTPS.');
                    return;
                }
            } catch {
                this.error.set('La URL de la imagen no es valida.');
                return;
            }
        }

        const fecha = new Date(`${datos.fecha_estreno}T00:00:00`);

        if (
            Number.isNaN(fecha.getTime()) ||
            fecha.toISOString().slice(0, 10) !== datos.fecha_estreno
        ) {
            this.error.set('La fecha de estreno no es valida.');
            return;
        }

        const datosGuardar: Omit<pelicula, 'id_pelicula' | 'generos'> = {
            titulo: datos.titulo,
            imagen: datos.imagen || null,
            sinopsis: datos.sinopsis || null,
            duracion_minutos: datos.duracion_minutos,
            fecha_estreno: datos.fecha_estreno,
            edad_minima: datos.edad_minima,
            disponible_principal: datos.disponible_principal,
            activa: datos.activa
        };

        this.guardando.set(true);

        try {
            const id = this.peliculaEditando();

            if (id === null) {
                await this.peliculaService.crearPelicula(
                    datosGuardar,
                    this.generosSeleccionados()
                );
                this.mensaje.set('La pelicula se creo correctamente.');
            } else {
                await this.peliculaService.actualizarPelicula(
                    id,
                    datosGuardar,
                    this.generosSeleccionados()
                );
                this.mensaje.set('La pelicula se actualizo correctamente.');
            }

            this.mostrarFormulario.set(false);
        } catch (error: unknown) {
            this.error.set(this.mensajeError(error));
        } finally {
            this.guardando.set(false);
        }
    }

    async desactivarPelicula(peliculaActual: pelicula): Promise<void> {
        const confirmado = window.confirm(
            `¿Querés desactivar la pelicula "${peliculaActual.titulo}"?`
        );

        if (!confirmado) {
            return;
        }

        this.error.set('');
        this.mensaje.set('');

        try {
            await this.peliculaService.desactivarPelicula(
                peliculaActual.id_pelicula
            );
            this.mensaje.set('La pelicula se desactivo correctamente.');
        } catch (error: unknown) {
            this.error.set(this.mensajeError(error));
        }
    }

    private mensajeError(error: unknown): string {
        return error instanceof Error
            ? error.message
            : 'Ocurrio un error inesperado.';
    }
}
