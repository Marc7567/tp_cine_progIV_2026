
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service.js';
import { SupabaseService } from '../services/supabase.service.js';

export const authEmpleadoGuard: CanActivateFn = async () => {
    const authService = inject(AuthService);
    const supabase = inject(SupabaseService).client;
    const router = inject(Router);

    const { data, error } = await supabase.auth.getSession();
    const user = data.session?.user;

    if (error || !user) {
        return router.createUrlTree(['/login']);
    }

    // Consultamos el perfil para no depender de una senal todavia sin cargar.
    const datosUsuario = await authService.cargarDatosUsuario(user.id);

    if (datosUsuario?.rol === 'empleado' || datosUsuario?.rol === 'administrador') {
        return true;
    }

    return router.createUrlTree(['/home']);
};
