import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service.js';

@Injectable({
    providedIn: 'root'
})
export class VisitasPeliculaService {
    private supabase = inject(SupabaseService).client;

    async registrarVisita(idPelicula: number): Promise<boolean> {
        if (!Number.isInteger(idPelicula) || idPelicula <= 0) {
            return false;
        }

        try {
            const { data, error: errorUsuario } =
                await this.supabase.auth.getUser();

            // Si hay una sesion valida, asociamos la visita al usuario.
            // Si no hay sesion, registramos una visita anonima.
            const idUsuario = errorUsuario ? null : data.user?.id ?? null;

            const { error } = await this.supabase
                .from('visitas_pelicula')
                .insert({
                    id_pelicula: idPelicula,
                    id_usuario: idUsuario
                });

            if (error) {
                console.error('Error al registrar visita:', error.message);
                return false;
            }

            return true;
        } catch (error) {
            console.error('No se pudo registrar la visita:', error);
            return false;
        }
    }
}
