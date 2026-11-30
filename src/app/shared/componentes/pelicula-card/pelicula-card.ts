import { Component, input } from '@angular/core';
import { pelicula } from '../../../core/models/pelicula.interface.js';
import { EdadMinimaPipe } from '../../pipes/edad-minima.pipe.js';
import { DuracionPipe } from '../../pipes/duracion.pipe.js';

@Component({
  selector: 'app-pelicula-card',
  imports: [EdadMinimaPipe, DuracionPipe],
  templateUrl: './pelicula-card.html',
  styleUrl: './pelicula-card.css'
})

export class PeliculaCard {
  pelicula = input.required<pelicula>();
}