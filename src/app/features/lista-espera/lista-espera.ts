import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RealtimeChannel } from '@supabase/supabase-js';
import { ListaEsperaService, EntradaListaEspera } from '../../core/services/lista-espera.service.js';
import { AuthService } from '../../core/services/auth.service.js';

@Component({
  selector: 'app-lista-espera',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink],
  templateUrl: './lista-espera.html',
  styleUrl: './lista-espera.css'
})
export class ListaEspera implements OnInit, OnDestroy {
  private readonly servicio = inject(ListaEsperaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  private canal: RealtimeChannel | null = null;

  readonly idFuncion = Number(this.route.snapshot.paramMap.get('idFuncion'));
  readonly esAdmin = computed(() => this.router.url.startsWith('/admin/lista-espera'));
  readonly posicion = signal<EntradaListaEspera | null>(null);
  readonly entradasAdmin = signal<EntradaListaEspera[]>([]);
  readonly cargando = signal(false);
  readonly procesando = signal(false);
  readonly error = signal('');
  readonly mensaje = signal('');

  readonly idUsuario = computed(() => 
    this.authService.currentUser()?.id ?? null
  );

  async ngOnInit(): Promise<void> {
    await this.cargar();

    if (!this.esAdmin() && this.idFuncion > 0) {
      this.canal = this.servicio.suscribirFuncion(this.idFuncion, () => {
        void this.cargar();
      });
    }
  }

  async ngOnDestroy(): Promise<void> {
    if (this.canal) await this.servicio.quitarSuscripcion(this.canal);
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');

    try {
      if (this.esAdmin()) {
        this.entradasAdmin.set(await this.servicio.listarAdministracion());

      } else if (this.idFuncion > 0) {
        this.posicion.set(await this.servicio.consultarPosicion(this.idFuncion));
      }

    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la lista de espera.');
    } finally {
      this.cargando.set(false);
    }
  }

  async unirse(): Promise<void> {
    if (!this.idFuncion || this.procesando()) {
      return;
    }

    this.procesando.set(true);
    this.error.set('');
    this.mensaje.set('');

    try {
      const resultado = await this.servicio.unirse(this.idFuncion);

      this.mensaje.set(
        resultado.estado === 'ofrecida'
          ? 'Ya tenes una butaca ofrecida. Revisa tus notificaciones.'
          : `Estas en la lista de espera. Tu posicion inicial es ${resultado.posicion}.`
      );

      await this.cargar();

    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo ingresar a la lista de espera.');
    } finally {
      this.procesando.set(false);
    }
  }

  async salir(): Promise<void> {
    const entrada = this.posicion();

    if (!entrada || this.procesando()) {
      return;
    }

    this.procesando.set(true);
    this.error.set('');
    this.mensaje.set('');

    try {
      await this.servicio.cancelar(entrada.id_espera);

      this.mensaje.set('Saliste de la lista de espera.');
      
      await this.cargar();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo salir de la lista.');

    } finally {
      this.procesando.set(false);
    }
  }

  comprarOferta(): void {
    const entrada = this.posicion();

    if (!this.idFuncion || !entrada || entrada.estado !== 'ofrecida' || !entrada.id_butaca) {
        return;
      }

    void this.router.navigate(['/compra-entrada', this.idFuncion], {
      queryParams: { butaca: entrada.id_butaca }
    });
  }

  funcionesActivas(): EntradaListaEspera[] {
    return this.entradasAdmin().filter((e) => e.estado === 'esperando' || e.estado === 'ofrecida');
  }

  idsFuncionesActivas(): number[] {
    return [...new Set(this.funcionesActivas().map((e) => e.id_funcion))];
  }

  nombrePeliculaPorFuncion(idFuncion: number): string {
    const entrada = this.funcionesActivas().find((e) => e.id_funcion === idFuncion);

    return entrada ? this.nombrePelicula(entrada) : `Funcion #${idFuncion}`;
  }

  cantidadPorFuncion(idFuncion: number): number {
    return this.funcionesActivas().filter((e) => e.id_funcion === idFuncion).length;
  }
  
  nombrePelicula(entrada: EntradaListaEspera): string {
    return entrada.funciones?.peliculas?.titulo ?? `Funcion #${entrada.id_funcion}`;
  }
}
