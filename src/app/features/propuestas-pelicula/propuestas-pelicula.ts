import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PropuestaPelicula } from '../../core/models/propuesta-pelicula.interface.js';
import { PropuestasPeliculaService } from '../../core/services/propuestas-pelicula.service.js';

@Component({
  selector: 'app-propuestas-pelicula',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './propuestas-pelicula.html',
  styleUrl: './propuestas-pelicula.css',
})
export class PropuestasPelicula implements OnInit {
  private readonly servicio = inject(PropuestasPeliculaService);
  propuestas = signal<PropuestaPelicula[]>([]);

  cargando = signal(false);
  enviando = signal(false);
  
  error = signal('');
  mensaje = signal('');
  titulo = signal('');
  descripcion = signal('');
  motivo = signal('');

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');

    try {
      this.propuestas.set(await this.servicio.listarPropias());

    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar las propuestas.');

    } finally {
      this.cargando.set(false);
    }
  }

  async enviar(): Promise<void> {
    this.error.set('');
    this.mensaje.set('');

    if (this.enviando()) {
      return;
    }

    const datos = {
      titulo: this.titulo().trim(),
      descripcion: this.descripcion().trim(),
      motivo: this.motivo().trim()
    };

    if (datos.titulo.length < 2 || datos.titulo.length > 100) {
      this.error.set('El titulo debe tener entre 2 y 100 caracteres.');
      return;
    }

    if (datos.descripcion.length < 3 || datos.descripcion.length > 2000) {
      this.error.set('La descripcion debe tener entre 3 y 2000 caracteres.');
      return;
    }

    if (datos.motivo.length < 3 || datos.motivo.length > 1000) {
      this.error.set('Contanos por que te gustaria que el cine incorpore esta pelicula.');
      return;
    }

    this.enviando.set(true);

    try {
      await this.servicio.crear(datos);
      this.titulo.set('');
      this.descripcion.set('');
      this.motivo.set('');
      this.mensaje.set('La propuesta se envio correctamente. Podes enviar otra cuando esta sea resuelta.');

      await this.cargar();

    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo enviar la propuesta.');
      
    } finally {
      this.enviando.set(false);
    }
  }
}
