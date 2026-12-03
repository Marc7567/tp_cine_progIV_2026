import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service.js';
import { SupabaseService } from '../services/supabase.service.js';

const permisosPorRuta: Array<[string, string]> = [
    ['/admin/propuestas-pelicula', 'propuestas'],
    ['/admin/lista-espera', 'lista_espera'],
    ['/admin/cancelar-funcion', 'cancelar_funcion'],
    ['/admin/cupones', 'descuentos'],
    ['/admin/descuentos', 'descuentos'],
    ['/admin/peliculas', 'peliculas'],
    ['/admin/funciones', 'funciones'],
    ['/admin/salas', 'salas'],
    ['/admin/candy-bar', 'candy_bar'],
    ['/admin/estadisticas', 'estadisticas'],
    ['/admin/actividad', 'actividad'],
];

export const authAdminGuard: CanActivateFn = async (_route, state) => {
    const authService = inject(AuthService);
    const supabase = inject(SupabaseService).client;
    const router = inject(Router);

    const { data, error } = await supabase.auth.getSession();
    const usuario = data.session?.user;

    if (error || !usuario) {
        return router.createUrlTree(['/login']);
    }

    const datosUsuario = authService.currentUserData()?.id_usuario === usuario.id
            ? authService.currentUserData()
            : await authService.cargarDatosUsuario(usuario.id);

    if (datosUsuario?.rol === 'administrador') {
        return true;
    }

    // El panel principal y las rutas desconocidas se reservan al administrador.
    const ruta = state.url.split('?')[0];
    const permiso = permisosPorRuta.find(([prefijo]) => ruta === prefijo || ruta.startsWith(`${prefijo}/`))?.[1];

    if (!permiso) {
        return router.createUrlTree(['/home']);
    }

    const { data: autorizado, error: errorPermiso } = await supabase.rpc('usuario_tiene_permiso_cine', {
        p_codigo: permiso
    });

    if (!errorPermiso && autorizado === true) {
        return true;
    }

    return router.createUrlTree(['/home']);
};
