import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { pelicula } from '../../../core/models/pelicula.interface.js';
import { PeliculaService } from '../../../core/services/pelicula.service.js';

interface Genero {
    id_genero: number;
    nombre: string;
}

interface DatosPelicula {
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
    selector: 'app-pelis-form',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule],
    templateUrl: './pelis-form.html',
    styleUrl: './pelis-form.css'
})
export class PelisForm implements OnInit {
    private readonly fb = inject(FormBuilder);
    private readonly peliculaService = inject(PeliculaService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    readonly generos = signal<Genero[]>([]);
    readonly generosSeleccionados = signal<number[]>([]);
    readonly cargando = signal(false);
    readonly guardando = signal(false);
    readonly error = signal('');
    readonly esEdicion = signal(false);
    readonly idPelicula = signal<number | null>(null);

    readonly peliculaForm = this.fb.group({
        titulo: ['', [
            Validators.required,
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

    async ngOnInit(): Promise<void> {
        this.cargando.set(true);
        this.error.set('');

        try {
            this.generos.set(await this.peliculaService.obtenerGeneros());

            const idTexto = this.route.snapshot.paramMap.get('id');

            if (idTexto !== null) {
                const id = Number(idTexto);

                if (!Number.isSafeInteger(id) || id <= 0) {
                    this.error.set('El identificador de la pelicula no es valido.');
                    return;
                }

                this.esEdicion.set(true);
                this.idPelicula.set(id);

                await this.peliculaService.recargarPeliculas();

                const peliculaActual =
                    this.peliculaService.getPeliculaById(id)();

                if (!peliculaActual) {
                    this.error.set('No se encontro la pelicula solicitada.');
                    return;
                }

                this.cargarDatosPelicula(peliculaActual);
            } else {
                // Si la pelicula proviene de una propuesta aceptada, se precargan titulo y sinopsis.
                const tituloPropuesta = this.route.snapshot.queryParamMap.get('titulo');
                const sinopsisPropuesta = this.route.snapshot.queryParamMap.get('sinopsis');
                if (tituloPropuesta || sinopsisPropuesta) {
                    this.peliculaForm.patchValue({
                        titulo: tituloPropuesta ?? '',
                        sinopsis: sinopsisPropuesta ?? '',
                        activa: true,
                        disponible_principal: false,
                    });
                }
            }
        } catch (error: unknown) {
            this.error.set(this.mensajeError(error));
        } finally {
            this.cargando.set(false);
        }
    }

    private cargarDatosPelicula(actual: pelicula): void {
        this.peliculaForm.reset({
            titulo: actual.titulo,
            imagen: actual.imagen ?? '',
            sinopsis: actual.sinopsis ?? '',
            duracion_minutos: actual.duracion_minutos,
            fecha_estreno: actual.fecha_estreno,
            edad_minima: actual.edad_minima,
            disponible_principal: actual.disponible_principal,
            activa: actual.activa
        });

        const ids = this.generos()
            .filter(genero => actual.generos.includes(genero.nombre))
            .map(genero => genero.id_genero);

        this.generosSeleccionados.set(ids);
    }

    cambiarGenero(id: number, evento: Event): void {
        const elemento = evento.target;

        if (!(elemento instanceof HTMLInputElement)) {
            return;
        }

        this.generosSeleccionados.update(ids => {
            if (elemento.checked) {
                return ids.includes(id) ? ids : [...ids, id];
            }

            return ids.filter(actual => actual !== id);
        });
    }

    generoSeleccionado(id: number): boolean {
        return this.generosSeleccionados().includes(id);
    }

    async guardarPelicula(): Promise<void> {
        this.error.set('');

        if (this.peliculaForm.invalid) {
            this.peliculaForm.markAllAsTouched();
            this.error.set('Revisa los campos del formulario.');
            return;
        }

        const valores = this.peliculaForm.getRawValue();

        const datos: DatosPelicula = {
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
            const id = this.idPelicula();

            if (id === null) {
                await this.peliculaService.crearPelicula(
                    datosGuardar,
                    this.generosSeleccionados()
                );
            } else {
                await this.peliculaService.actualizarPelicula(
                    id,
                    datosGuardar,
                    this.generosSeleccionados()
                );
            }

            await this.router.navigate(['/admin/peliculas']);
        } catch (error: unknown) {
            this.error.set(this.mensajeError(error));
        } finally {
            this.guardando.set(false);
        }
    }

    cancelar(): void {
        void this.router.navigate(['/admin/peliculas']);
    }

    private mensajeError(error: unknown): string {
        return error instanceof Error
            ? error.message
            : 'Ocurrio un error inesperado.';
    }
}
