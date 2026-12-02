import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { pelicula } from '../../../core/models/pelicula.interface.js';
import { PeliculaService } from '../../../core/services/pelicula.service.js';

@Component({
    selector: 'app-peliculas-admin',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './peliculas-admin.html',
    styleUrl: './peliculas-admin.css'
})
export class PeliculasAdmin {
    private readonly peliculaService = inject(PeliculaService);
    private readonly router = inject(Router);

    readonly peliculas = this.peliculaService.peliculas;
    readonly cargando = this.peliculaService.cargando;

    error = '';
    mensaje = '';

    async ngOnInit(): Promise<void> {
        try {
            await this.peliculaService.recargarPeliculas();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        }
    }

    nuevaPelicula(): void {
        void this.router.navigate(['/admin/peliculas/agregar']);
    }

    editarPelicula(actual: pelicula): void {
        void this.router.navigate([
            '/admin/peliculas/editar',
            actual.id_pelicula
        ]);
    }

    async desactivarPelicula(actual: pelicula): Promise<void> {
        const confirmado = window.confirm(
            `Queres desactivar la pelicula "${actual.titulo}"?`
        );

        if (!confirmado) {
            return;
        }

        this.error = '';
        this.mensaje = '';

        try {
            await this.peliculaService.desactivarPelicula(
                actual.id_pelicula
            );

            this.mensaje = 'La pelicula se desactivo correctamente.';
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        }
    }

    private mensajeError(error: unknown): string {
        return error instanceof Error
            ? error.message
            : 'Ocurrio un error inesperado.';
    }
}
