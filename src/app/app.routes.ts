import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard.js';
import { authEmpleadoGuard } from './core/guards/auth-empleado.guard.js';
import { authAdminGuard } from './core/guards/auth-admin.guard.js';

export const routes: Routes = [
  {
    path: '', redirectTo: '/home', pathMatch: 'full'
  },
  {
    path: 'home',
    loadComponent: () => import('./features/home/home').then(c => c.Home)
  },
  {
    path: 'pelicula/:id',
    loadComponent: () => import('./features/pelicula-detail/pelicula-detail').then(c => c.PeliculaDetail)
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then(c => c.Login)
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register/register').then(c => c.Register)
  },
  {
    path: 'proximamente',
    loadComponent: () => import('./features/proximamente/proximamente').then(c => c.Proximamente)
  },
  {
    path: 'proponer-pelicula',
    canActivate: [authGuard],
    loadComponent: () => import('./features/propuestas-pelicula/propuestas-pelicula').then(c => c.PropuestasPelicula)
  },
  {
    path: 'notificaciones',
    canActivate: [authGuard],
    loadComponent: () => import('./features/notificaciones/notificaciones').then(c => c.Notificaciones)
  },
  {
    path: 'perfil',
    loadComponent: () => import('./features/perfil-usu/perfil-usu').then(c => c.PerfilUsu),
    canActivate: [authGuard]
  },
  {
    path: 'mis-compras',
    loadComponent: () => import('./features/mis-compras/mis-compras').then(c => c.MisCompras),
    canActivate: [authGuard]
  },
  {
    path: 'resenas/:id',
    loadComponent: () => import('./features/resenas/resenas').then(c => c.Resenas)
  },
  {
    path: 'compra-entrada/:idFuncion',
    loadComponent: () => import('./features/compra-entrada/compra-entrada').then(c => c.CompraEntrada)
  },
  {
    path: 'candy-bar/:idFuncion/:idButaca',
    loadComponent: () => import('./features/candy-bar/candy-bar').then(c => c.CandyBar)
  },
  {
    path: 'form-compra/:idFuncion/:idButaca',
    loadComponent: () => import('./features/form-compra/form-compra').then(c => c.FormCompra)
  },
  {
    path: 'metodo-pago',
    loadComponent: () => import('./features/metodo-pago/metodo-pago').then(c => c.MetodoPago)
  },
  {
    path: 'generar-pdf',
    loadComponent: () => import('./features/generar-pdf/generar-pdf').then(c => c.GenerarPdf)
  },  

  // Ruta solo para empleados
  {
    path: 'empleado',
    canActivate: [authEmpleadoGuard],
    loadComponent: () => import('./features/usu-empleado/validar-entrada/validar-entrada').then(c => c.ValidarEntrada)
  },

  // Ruta solo para ADMINISTRADORES
  {
    path: 'admin',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/usu-admin/usu-admin').then(c => c.UsuAdmin)
  },
  {
    path: 'admin/peliculas',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/peliculas-admin/peliculas-admin').then(c => c.PeliculasAdmin)
  },
  {
    path: 'admin/peliculas/agregar',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/pelis-form/pelis-form').then(c => c.PelisForm)
  },
  {
    path: 'admin/peliculas/editar/:id',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/pelis-form/pelis-form').then(c => c.PelisForm)
  },
  {
    path: 'admin/salas',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/salas-admin/salas-admin.js').then(c => c.SalasAdmin)
  },
  {
    path: 'admin/funciones',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/funciones-admin/funciones-admin.js').then(c => c.FuncionesAdmin)
  },
  {
    path: 'admin/candy-bar',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/candy-bar-admin/candy-bar-admin.js') .then(c => c.CandyBarAdmin)
  },
  {
    path: 'admin/descuentos',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/descuentos-admin.ts/descuentos-admin.js').then(c => c.DescuentosAdmin)
  },

  {
    path: 'admin/estadisticas',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/estadisticas/estadisticas').then(c => c.Estadisticas)
  },
  {
    path: 'admin/actividad',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/actividad-admin/actividad-admin').then(c => c.ActividadAdmin)
  },
  {
    path: 'admin/propuestas-pelicula',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/propuestas-pelicula-admin/propuestas-pelicula-admin.js').then(c => c.PropuestasPeliculaAdmin)
  },
  {
    path: 'admin/permisos',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/permisos-admin/permisos-admin').then(c => c.PermisosAdmin)
  },
  {
    path: 'admin/lista-espera',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/lista-espera/lista-espera').then(c => c.ListaEspera)
  },
  {
    path: 'admin/cancelar-funcion',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/cancelacion-funcion/cancelacion-funcion').then(c => c.CancelacionFuncion)
  },
  {
    path: 'admin/cupones',
    canActivate: [authAdminGuard],
    loadComponent: () => import('./features/administrador/cupones-admin/cupones-admin').then(c => c.CuponesAdmin)
  },
  {
    path: 'lista-espera/:idFuncion',
    canActivate: [authGuard],
    loadComponent: () => import('./features/lista-espera/lista-espera').then(c => c.ListaEspera)
  },

  // Ruta para manejar rutas no encontradas
  {
    path: '**',
    redirectTo: '/home'
  }
];