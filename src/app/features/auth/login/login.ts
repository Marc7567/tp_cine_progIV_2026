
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
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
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
      const { data, error } = await this.authService.signIn(
        email!, password!
      );

      if (error) {
        throw error;
      }

      if (!data.user) {
        throw new Error('No se encontraron los datos del usuario.');
      }

      // Cargamos el perfil antes de decidir la pantalla de destino.
      const usuario = await this.authService.cargarDatosUsuario(
        data.user.id
      );

      if (!usuario) {
        await this.authService.signOut();
        throw new Error('No se encontraron los datos del usuario.');
      }

      if (usuario.rol === 'administrador') {
        await this.router.navigate(['/admin']);

      } else if (usuario.rol === 'empleado') {
        await this.router.navigate(['/empleado']);

      } else {
        await this.router.navigate(['/home']);
      }
    } catch (error: unknown) {
      const mensaje =
        error instanceof Error ? error.message : String(error ?? '');

      this.errorMessage.set(this.traducirError(mensaje));
    } finally {
      this.isLoading.set(false);
    }
  }

  private traducirError(mensaje: string): string {
    const texto = mensaje.toLowerCase();

    if (
      texto.includes('invalid login credentials') ||
      texto.includes('invalid credentials') ||
      texto.includes('invalid email or password')
    ) {
      return 'El correo electronico o la contraseña son incorrectos.';
    }

    if (
      texto.includes('email not confirmed') ||
      texto.includes('email unconfirmed')
    ) {
      return 'Tu correo electronico todavia no esta confirmado. Revisa tu bandeja de entrada.';
    }

    if (texto.includes('user not found') || texto.includes('no user')) {
      return 'No existe una cuenta registrada con ese correo electronico.';
    }

    if (
      texto.includes('too many requests') ||
      texto.includes('rate limit')
    ) {
      return 'Hubo demasiados intentos. Espera un momento antes de volver a intentarlo.';
    }

    if (texto.includes('network') || texto.includes('fetch')) {
      return 'No se pudo conectar con el servicio de inicio de sesion. Comprueba tu conexion.';
    }

    return 'No se pudo iniciar sesion. Verifica que el correo y la contraseña sean correctos.';
  }
}
