import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service.js';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './usu-admin.html',
  styleUrl: './usu-admin.css'
})
export class UsuAdmin {
  private authService = inject(AuthService);
  private router = inject(Router);

  usuario = this.authService.currentUserData;

  async cerrarSesion(): Promise<void> {
    const { error } = await this.authService.signOut();

    if (error) {
      console.error('No se pudo cerrar la sesion:', error.message);
      return;
    }

    await this.router.navigate(['/login']);
  }
}