import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service.js';

export const authEmpleadoGuard: CanActivateFn = async () => {
    const authService = inject(AuthService);
    const router = inject(Router);
    
    // comprobamos si el usuario esta logueado
    const user = authService.currentUser();

    if (!user) {
        // si no esta logueado lo redirige a /login
        return router.createUrlTree(['/login']);
    }

    // obtenemos los datos del usuario (desde authService)
    // si no lo sacamos de la base de datos
    const usuario = authService.currentUserData() ?? await authService.cargarDatosUsuario(user.id);
    
    // verificamos que el rol del usuario sea ture
    if (usuario?.rol === 'empleado') {
        return true;
    }

    return router.createUrlTree(['/home']);
};