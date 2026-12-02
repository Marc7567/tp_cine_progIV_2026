import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service.js';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  standalone: true,
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  loginForm = this.fb.group({
    email: ['', [
      Validators.required,
      Validators.email]
    ],
    password: ['', [
      Validators.required,
      Validators.minLength(6),
      Validators.pattern(/^[0-9]+$/)]],
  });

  isLoading = signal(false);
  errorMessage = signal<string | null>(null);


  async onSubmit(): Promise<void> {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.loginForm.value;

    try {
      const { error } = await this.authService.signIn(email!, password!);

      if (error) {
        throw error;
      }

      // Obtenemos los datos del usuario autenticado.
      const usuario = this.authService.currentUserData();

      // Redirigimos segun el rol.
      if (usuario?.rol === 'administrador') {
        // si es administrador, redirigimos a la pagina de administracion.
        await this.router.navigate(['/admin']);

      } else if (usuario?.rol === 'empleado') {
        // si es empleado, redirigimos a la pagina de empleado.
        await this.router.navigate(['/empleado']);
      } else {
        // si es usuario normal, redirigimos a la pagina de inicio.
        await this.router.navigate(['/home']);
      }
    } catch (error: unknown) {
      this.errorMessage.set(
        error instanceof Error 
        ? error.message : 'Error al iniciar sesion.'
      );
    } finally {
      this.isLoading.set(false);
    }
  }

}
