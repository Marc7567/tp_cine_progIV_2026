import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service.js';

interface SeccionAdmin {
  titulo: string;
  descripcion: string;
  requisitos: string;
  icono: string;
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './usu-admin.html',
  styleUrl: './usu-admin.css'
})

export class UsuAdmin {
  private authService = inject(AuthService);
  private router = inject(Router);

  usuario = this.authService.currentUserData;

  secciones: SeccionAdmin[] = [
    {
      titulo: 'Peliculas',
      descripcion: 'Crear, editar y seleccionar las peliculas de la pagina principal.',
      requisitos: '40–42',
      icono: '🎬'
    },
    {
      titulo: 'Funciones y salas',
      descripcion: 'Administrar horarios, modalidades, idiomas, salas y butacas.',
      requisitos: '43–47',
      icono: '🎟️'
    },
    {
      titulo: 'Candy Bar y combos',
      descripcion: 'Gestionar productos, categorias y combos.',
      requisitos: '48–49',
      icono: '🍿'
    },
    {
      titulo: 'Descuentos y preventa',
      descripcion: 'Configurar descuentos, cupones, recompensas y preventas.',
      requisitos: '50–53',
      icono: '🏷️'
    },
    {
      titulo: 'Reportes y estadisticas',
      descripcion: 'Consultar facturacion, entradas vendidas, peliculas vistas y productos mas vendidos.',
      requisitos: '54–57',
      icono: '📊'
    },
    {
      titulo: 'Registro de actividad',
      descripcion: 'Consultar las acciones realizadas por administradores y empleados.',
      requisitos: '58',
      icono: '🧾'
    }
  ];

  async cerrarSesion(): Promise<void> {
    const { error } = await this.authService.signOut();

    if (error) {
      console.error('No se pudo cerrar la sesion:', error.message);
      return;
    }

    await this.router.navigate(['/login']);
  }
}
