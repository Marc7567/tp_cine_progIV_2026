import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service.js';
import { SupabaseService } from '../services/supabase.service.js';

export const authAdminGuard: CanActivateFn = async () => {
    const authService = inject(AuthService);
    const supabase = inject(SupabaseService).client;
    const router = inject(Router);

    const { data, error } = await supabase.auth.getSession();
    const usuario = data.session?.user;

    if (error || !usuario) {
        return router.createUrlTree(['/login']);
    }

    const datosUsuario =
        authService.currentUserData()?.id_usuario === usuario.id
            ? authService.currentUserData()
            : await authService.cargarDatosUsuario(usuario.id);

    if (datosUsuario?.rol === 'administrador') {
        return true;
    }

    return router.createUrlTree(['/home']);
};
