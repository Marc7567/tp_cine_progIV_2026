import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service.js';
import { SupabaseService } from '../services/supabase.service.js';

export const authAdminGuard: CanActivateFn = async () => {
    const authService = inject(AuthService);
    const supabase = inject(SupabaseService).client;
    const router = inject(Router);

    // Obtenemos el usuario autenticado.
    const usuarioActual = authService.currentUser();

    const { data: { user } } = usuarioActual
        ? { data: { user: usuarioActual } }
        : await supabase.auth.getUser();

    // Si no hay una sesion iniciada, volvemos al login.
    if (!user) {
        return router.createUrlTree(['/login']);
    }

    // Obtenemos los datos de la tabla usuarios.
    const usuario = authService.currentUserData()
        ?? await authService.cargarDatosUsuario(user.id);

    // Solamente el administrador puede acceder.
    if (usuario?.rol === 'administrador') {
        return true;
    }

    return router.createUrlTree(['/home']);
};
