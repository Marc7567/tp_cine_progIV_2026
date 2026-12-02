import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PeliculaService } from '../../../core/services/pelicula.service.js';
import { DescuentosAdminService, ConfiguracionDescuento, CuponAdmin, PreventaAdmin, RecompensaAdmin } from '../../../core/services/services-admin/descuentos-admin.service.js';

type SeccionBeneficios = 'primera-compra' | 'cupones' | 'recompensas' | 'preventas';

@Component({
    selector: 'app-descuentos-admin',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './descuentos-admin.html',
    styleUrl: './descuentos-admin.css'
})
export class DescuentosAdmin implements OnInit {
    private readonly servicio = inject(DescuentosAdminService);
    private readonly peliculaService = inject(PeliculaService);

    seccion: SeccionBeneficios = 'primera-compra';
    peliculas = this.peliculaService.peliculas;

    configuracion: ConfiguracionDescuento | null = null;
    porcentajePrimeraCompra = 0;
    cupones: CuponAdmin[] = [];
    recompensas: RecompensaAdmin[] = [];
    preventas: PreventaAdmin[] = [];

    cargando = false;
    guardando = false;
    error = '';
    mensaje = '';

    mostrarFormularioCupon = false;
    mostrarFormularioRecompensa = false;
    mostrarFormularioPreventa = false;

    idCuponEditando: number | null = null;
    idRecompensaEditando: number | null = null;
    idPreventaEditando: number | null = null;

    cupon: Omit<CuponAdmin, 'id_cupon'> = this.cuponVacio();
    recompensa: Omit<RecompensaAdmin, 'id_recompensa'> = this.recompensaVacia();
    preventa: Omit<PreventaAdmin, 'id_preventa'> = this.preventaVacia();

    ngOnInit(): void {
        void this.cargarTodo();
    }

    private cuponVacio(): Omit<CuponAdmin, 'id_cupon'> {
        return {
            codigo: '',
            porcentaje_descuento: 10,
            edad_minima: 50,
            fecha_inicio: null,
            fecha_fin: null,
            activo: true,
        };
    }

    private recompensaVacia(): Omit<RecompensaAdmin, 'id_recompensa'> {
        return {
            nombre: '',
            descripcion: '',
            tipo: 'descuento',
            valor: 0,
            costo_puntos: 100,
            activa: true,
        };
    }

    private preventaVacia(): Omit<PreventaAdmin, 'id_preventa'> {
        return {
            id_pelicula: 0,
            fecha_inicio: '',
            fecha_fin: '',
            precio_especial: 0,
            habilitada: true,
        };
    }

    async cargarTodo(): Promise<void> {
        this.cargando = true;
        this.error = '';

        try {
            const [configuracion, cupones, recompensas, preventas] = await Promise.all([
                this.servicio.obtenerConfiguracion(),
                this.servicio.listarCupones(),
                this.servicio.listarRecompensas(),
                this.servicio.listarPreventas(),
            ]);

            this.configuracion = configuracion;
            this.porcentajePrimeraCompra = Number(configuracion.porcentaje_primera_compra);
            this.cupones = cupones;
            this.recompensas = recompensas;
            this.preventas = preventas;
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.cargando = false;
        }
    }

    cambiarSeccion(seccion: SeccionBeneficios): void {
        this.seccion = seccion;
        this.error = '';
        this.mensaje = '';
        this.cancelarFormularios();
    }

    cancelarFormularios(): void {
        this.mostrarFormularioCupon = false;
        this.mostrarFormularioRecompensa = false;
        this.mostrarFormularioPreventa = false;
        this.idCuponEditando = null;
        this.idRecompensaEditando = null;
        this.idPreventaEditando = null;
        this.cupon = this.cuponVacio();
        this.recompensa = this.recompensaVacia();
        this.preventa = this.preventaVacia();
    }

    async guardarPrimeraCompra(): Promise<void> {
        this.error = '';
        this.mensaje = '';
        this.guardando = true;

        try {
            await this.servicio.guardarDescuentoPrimeraCompra(Number(this.porcentajePrimeraCompra));
            this.mensaje = 'El descuento de primera compra se guardo correctamente.';
            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    nuevoCupon(): void {
        this.error = '';
        this.mensaje = '';
        this.idCuponEditando = null;
        this.cupon = this.cuponVacio();
        this.mostrarFormularioCupon = true;
    }

    editarCupon(cupon: CuponAdmin): void {
        this.idCuponEditando = cupon.id_cupon;
        this.cupon = {
            codigo: cupon.codigo,
            porcentaje_descuento: Number(cupon.porcentaje_descuento),
            edad_minima: Number(cupon.edad_minima),
            fecha_inicio: cupon.fecha_inicio,
            fecha_fin: cupon.fecha_fin,
            activo: cupon.activo,
        };
        this.mostrarFormularioCupon = true;
        this.error = '';
        this.mensaje = '';
    }

    async guardarCupon(): Promise<void> {
        this.error = '';
        this.mensaje = '';
        this.guardando = true;

        try {
            const datos = {
                ...this.cupon,
                codigo: this.cupon.codigo.trim().toUpperCase(),
                porcentaje_descuento: Number(this.cupon.porcentaje_descuento),
                edad_minima: Number(this.cupon.edad_minima),
            };

            if (this.idCuponEditando !== null) {
                await this.servicio.actualizarCupon(this.idCuponEditando, datos);
                this.mensaje = 'El cupon se actualizo correctamente.';
            } else {
                await this.servicio.crearCupon(datos);
                this.mensaje = 'El cupon se creo correctamente.';
            }

            this.cancelarFormularios();
            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    nuevoRecompensa(): void {
        this.idRecompensaEditando = null;
        this.recompensa = this.recompensaVacia();
        this.mostrarFormularioRecompensa = true;
        this.error = '';
        this.mensaje = '';
    }

    editarRecompensa(item: RecompensaAdmin): void {
        this.idRecompensaEditando = item.id_recompensa;
        this.recompensa = {
            nombre: item.nombre,
            descripcion: item.descripcion ?? '',
            tipo: item.tipo,
            valor: item.valor === null ? null : Number(item.valor),
            costo_puntos: Number(item.costo_puntos),
            activa: item.activa,
        };
        this.mostrarFormularioRecompensa = true;
        this.error = '';
        this.mensaje = '';
    }

    async guardarRecompensa(): Promise<void> {
        this.error = '';
        this.mensaje = '';
        this.guardando = true;

        try {
            const datos = {
                ...this.recompensa,
                nombre: this.recompensa.nombre.trim(),
                tipo: this.recompensa.tipo.trim(),
                descripcion: this.recompensa.descripcion?.trim() || null,
                costo_puntos: Number(this.recompensa.costo_puntos),
                valor:
                    this.recompensa.valor === null || this.recompensa.valor === ('' as unknown as number)
                        ? null
                        : Number(this.recompensa.valor),
            };

            if (this.idRecompensaEditando !== null) {
                await this.servicio.actualizarRecompensa(this.idRecompensaEditando, datos);
                this.mensaje = 'La recompensa se actualizo correctamente.';
            } else {
                await this.servicio.crearRecompensa(datos);
                this.mensaje = 'La recompensa se creo correctamente.';
            }

            this.cancelarFormularios();
            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    nuevaPreventa(): void {
        this.idPreventaEditando = null;
        this.preventa = this.preventaVacia();
        this.mostrarFormularioPreventa = true;
        this.error = '';
        this.mensaje = '';
    }

    editarPreventa(item: PreventaAdmin): void {
        this.idPreventaEditando = item.id_preventa;
        this.preventa = {
            id_pelicula: item.id_pelicula,
            fecha_inicio: item.fecha_inicio,
            fecha_fin: item.fecha_fin,
            precio_especial: Number(item.precio_especial),
            habilitada: item.habilitada,
        };
        this.mostrarFormularioPreventa = true;
        this.error = '';
        this.mensaje = '';
    }

    async guardarPreventa(): Promise<void> {
        this.error = '';
        this.mensaje = '';
        this.guardando = true;

        try {
            const datos = {
                ...this.preventa,
                id_pelicula: Number(this.preventa.id_pelicula),
                precio_especial: Number(this.preventa.precio_especial),
            };

            if (this.idPreventaEditando !== null) {
                await this.servicio.actualizarPreventa(this.idPreventaEditando, datos);
                this.mensaje = 'La preventa se actualizo correctamente.';
            } else {
                await this.servicio.crearPreventa(datos);
                this.mensaje = 'La preventa se creo correctamente.';
            }

            this.cancelarFormularios();
            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    nombrePelicula(id: number): string {
        return this.peliculas().find((p) => p.id_pelicula === id)?.titulo ?? `Pelicula #${id}`;
    }

    private mensajeError(error: unknown): string {
        return error instanceof Error ? error.message : 'Ocurrio un error inesperado.';
    }
}
