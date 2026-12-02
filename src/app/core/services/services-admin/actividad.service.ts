import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../supabase.service.js';

@Injectable({
    providedIn: 'root'
})
export class ActividadService {
    private supabase = inject(SupabaseService).client;

    async registrar(accion: string, descripcion: string): Promise<boolean> {
        try {
            const {
                data: { user },
                error: errorUsuario,
            } = await this.supabase.auth.getUser();

            if (errorUsuario || !user) {
                console.error('No se pudo identificar al usuario para registrar la actividad.');
                return false;
            }

            const { error } = await this.supabase.from('actividades').insert({
                id_usuario: user.id,
                accion,
                descripcion,
            });

            if (error) {
                console.error('Error al registrar actividad:', error.message);
                return false;
            }

            return true;
        } catch (error) {
            console.error('Error inesperado al registrar actividad:', error);
            return false;
        }
    }
}
