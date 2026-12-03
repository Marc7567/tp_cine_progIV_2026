import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PropuestaPelicula } from '../../../core/models/propuesta-pelicula.interface.js';
import { PropuestasPeliculaService } from '../../../core/services/propuestas-pelicula.service.js';

@Component({
  selector: 'app-propuestas-pelicula-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './propuestas-pelicula-admin.html',
  styleUrl: './propuestas-pelicula-admin.css',
})
export class PropuestasPeliculaAdmin implements OnInit {
  private readonly servicio = inject(PropuestasPeliculaService);
  private readonly router = inject(Router);

  propuestas = signal<PropuestaPelicula[]>([]);
  respuesta = signal<Record<number, string>>({});
  cargando = signal(false);
  resolviendo = signal<number | null>(null);
  error = signal('');
  mensaje = signal('');

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true); this.error.set('');

    try { 
      this.propuestas.set(await this.servicio.listarPendientes()); 
    }
    catch (error) { 
      this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar las propuestas.'); 
    }
    finally { 
      this.cargando.set(false); 
    }
  }

  cambiarRespuesta(id: number, valor: string): void { 
    this.respuesta.update(actual => ({ ...actual, [id]: valor })); 
  }

  async aceptar(propuesta: PropuestaPelicula): Promise<void> {
    this.resolviendo.set(propuesta.id_propuesta); 

    this.error.set(''); 
    this.mensaje.set('');

    try {
      const resultado = await this.servicio.resolver(propuesta.id_propuesta, 'aceptada', 
        this.respuesta()[propuesta.id_propuesta] ?? 
        'La propuesta fue aceptada. Completa los datos que faltan para publicar la pelicula.');

      await this.router.navigate(['/admin/peliculas/agregar'], 
        { queryParams: { 
          propuesta: resultado.id_propuesta, 
          titulo: resultado.titulo, 
          sinopsis: resultado.descripcion} 
        }
      );
    } catch (error) { 
      this.error.set(error instanceof Error ? 
        error.message : 'No se pudo aceptar la propuesta.'); 
    }
    finally { 
      this.resolviendo.set(null); await this.cargar(); 
    }
  }

  async rechazar(propuesta: PropuestaPelicula): Promise<void> {
    this.resolviendo.set(propuesta.id_propuesta); 
    this.error.set(''); 
    this.mensaje.set('');

    try {
      await this.servicio.resolver(propuesta.id_propuesta, 
        'rechazada', 
        this.respuesta()[propuesta.id_propuesta] ?? 'Gracias por la sugerencia. Por el momento no se incorporara esta pelicula.');
      
        this.mensaje.set(`La propuesta "${propuesta.titulo}" fue rechazada.`);
      
        await this.cargar();

    } catch (error) { 
      this.error.set(error instanceof Error ? error.message : 'No se pudo rechazar la propuesta.'); 
    }
    finally { 
      this.resolviendo.set(null); 
    }
  }
}
