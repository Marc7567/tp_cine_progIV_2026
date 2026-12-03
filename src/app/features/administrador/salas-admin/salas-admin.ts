import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
    ButacaAdmin,
    Sala,
    SalasAdminService,
} from '../../../core/services/services-admin/salas-admin.service.js';
import { AuthService } from '../../../core/services/auth.service.js';
import { ActividadService } from '../../../core/services/services-admin/actividad.service.js';

@Component({
    selector: 'app-salas-admin',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './salas-admin.html',
    styleUrl: './salas-admin.css',
})
export class SalasAdmin implements OnInit {
    private readonly salasService = inject(SalasAdminService);
    readonly authService = inject(AuthService);
    private readonly actividadService = inject(ActividadService);

    salas: Sala[] = [];
    butacas: ButacaAdmin[] = [];

    salaSeleccionada: Sala | null = null;

    numero = 1;
    nombre = '';
    capacidad = 532;
    precioVipActual = 1500;
    precioVipNuevo = 1500;
    guardandoPrecioVip = false;

    filtroTipo: 'todas' | 'normal' | 'accesible' | 'vip' = 'todas';

    cargando = false;
    guardando = false;
    error = '';
    mensaje = '';

    editandoSala = false;
    guardandoSala = false;

    numeroEdicion = 1;
    nombreEdicion = '';

    ngOnInit(): void {
        void this.cargarSalas();
        if (this.authService.currentUserData()?.rol === 'administrador') void this.cargarPrecioVip();
    }

    private async cargarPrecioVip(): Promise<void> {
        try {
            this.precioVipActual = await this.salasService.obtenerPrecioVip();
            this.precioVipNuevo = this.precioVipActual;

        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        }
    }

    async guardarPrecioVip(): Promise<void> {
        if (this.guardandoPrecioVip) return;

        const precio = Number(this.precioVipNuevo);

        if (!Number.isFinite(precio) || precio < 0) {
            this.error = 'El precio VIP debe ser un numero valido igual o mayor que cero.';
            return;
        }

        this.guardandoPrecioVip = true;
        this.error = '';
        this.mensaje = '';
        
        try {
            await this.salasService.guardarPrecioVip(precio);
            
            this.precioVipActual = precio;

            await this.actividadService.registrar(
                'configurar_precio_vip',
                `Precio adicional VIP actualizado a $${precio}.`
            );
            this.mensaje = 'El precio adicional VIP quedo actualizado. Se aplicara a las butacas VIP de las salas nuevas.';

        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.guardandoPrecioVip = false;
        }
    }

    async cargarSalas(): Promise<void> {
        this.cargando = true;
        this.error = '';

        try {
            this.salas = await this.salasService.listarSalas();

            if (this.salaSeleccionada) {
                const actualizada = this.salas.find(
                    (sala) => sala.id_sala === this.salaSeleccionada?.id_sala
                );

                if (actualizada) {
                    this.salaSeleccionada = actualizada;
                    await this.seleccionarSala(actualizada);
                } else {
                    this.salaSeleccionada = null;
                    this.butacas = [];
                }
            }
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.cargando = false;
        }
    }

    async crearSala(): Promise<void> {
        this.error = '';
        this.mensaje = '';

        if (!Number.isInteger(Number(this.numero)) || Number(this.numero) <= 0) {
            this.error = 'El numero de sala debe ser un entero mayor que cero.';
            return;
        }

        if (!Number.isInteger(Number(this.capacidad)) || Number(this.capacidad) <= 0) {
            this.error = 'La capacidad debe ser un entero mayor que cero.';
            return;
        }

        this.guardando = true;

        try {
            const idSala = await this.salasService.crearSala({
                numero: Number(this.numero),
                nombre: this.nombre.trim(),
                capacidad: Number(this.capacidad),
            });

            this.mensaje = `La sala ${this.numero} se creo correctamente con sus butacas.`;
            this.numero = Math.max(1, ...this.salas.map((sala) => sala.numero)) + 1;
            this.nombre = '';
            this.capacidad = 532;

            await this.cargarSalas();

            const salaCreada = this.salas.find((sala) => sala.id_sala === idSala);

            if (salaCreada) {
                await this.seleccionarSala(salaCreada);
            }
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    async seleccionarSala(sala: Sala): Promise<void> {
        this.salaSeleccionada = sala;
        this.filtroTipo = 'todas';
        this.error = '';
        this.mensaje = '';
        this.cargando = true;

        try {
            this.butacas = await this.salasService.listarButacas(sala.id_sala);
        } catch (error: unknown) {
            this.butacas = [];
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.cargando = false;
        }
    }

    get butacasFiltradas(): ButacaAdmin[] {
        if (this.filtroTipo === 'todas') {
            return this.butacas;
        }

        return this.butacas.filter((butaca) => butaca.tipo === this.filtroTipo);
    }

    contarButacas(tipo: 'normal' | 'accesible' | 'vip'): number {
        return this.butacas.filter((butaca) => butaca.tipo === tipo).length;
    }

    async cambiarTipoButaca(
        butaca: ButacaAdmin,
        tipo: 'normal' | 'accesible' | 'vip',
    ): Promise<void> {
        this.error = '';
        this.mensaje = '';

        // comprobamos si la sala está desactivada antes de permitir cambios en las butacas
        if (this.salaSeleccionada && !this.salaSeleccionada.activa) {
            this.error = 'No podes modificar las butacas de una sala desactivada.';
            return;
        }

        const precioAnterior = Number(butaca.precio_extra) || 0;
        const precioNuevo = tipo === 'normal' ? 0 : precioAnterior;

        try {
            await this.salasService.actualizarButaca(butaca, tipo, precioNuevo);

            this.butacas = this.butacas.map((actual) =>
                actual.id_butaca === butaca.id_butaca
                    ? { ...actual, tipo, precio_extra: precioNuevo }
                    : actual,
            );

            this.mensaje = `La butaca ${butaca.fila}${butaca.columna} se actualizo correctamente.`;
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        }
    }

    async cambiarPrecioExtra(butaca: ButacaAdmin, valor: string | number): Promise<void> {
        this.error = '';
        this.mensaje = '';

        const precio = Number(valor);

        if (this.salaSeleccionada && !this.salaSeleccionada.activa) {
            this.error = 'No podes modificar las butacas de una sala desactivada.';
            return;
        }

        if (!Number.isFinite(precio) || precio < 0) {
            this.error = 'El precio adicional debe ser un numero igual o mayor que cero.';
            await this.seleccionarSala(this.salaSeleccionada!);
            return;
        }

        if (butaca.tipo === 'normal' && precio !== 0) {
            this.error = 'Las butacas normales no pueden tener precio adicional.';
            await this.seleccionarSala(this.salaSeleccionada!);
            return;
        }

        try {
            await this.salasService.actualizarButaca(butaca, butaca.tipo, precio);

            this.butacas = this.butacas.map((actual) =>
                actual.id_butaca === butaca.id_butaca ? { ...actual, precio_extra: precio } : actual,
            );

            this.mensaje = `El precio adicional de ${butaca.fila}${butaca.columna} se actualizo.`;
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
            if (this.salaSeleccionada) {
                await this.seleccionarSala(this.salaSeleccionada);
            }
        }
    }

    private obtenerMensajeError(error: unknown): string {
        return error instanceof Error ? error.message : 'Ocurrio un error inesperado.';
    }

    editarSala(sala: Sala): void {
        this.salaSeleccionada = sala;
        this.numeroEdicion = sala.numero;
        this.nombreEdicion = sala.nombre ?? '';
        this.editandoSala = true;
        this.error = '';
        this.mensaje = '';
    }

    cancelarEdicionSala(): void {
        this.editandoSala = false;
        this.error = '';
    }

    async guardarEdicionSala(): Promise<void> {
        this.error = '';
        this.mensaje = '';

        if (!this.salaSeleccionada) {
            this.error = 'Selecciona una sala para editar.';
            return;
        }

        if (!Number.isInteger(Number(this.numeroEdicion)) || Number(this.numeroEdicion) <= 0) {
            this.error = 'El numero de sala debe ser un entero mayor que cero.';
            return;
        }

        this.guardandoSala = true;

        try {
            const idSala = this.salaSeleccionada.id_sala;

            await this.salasService.actualizarSala(
                idSala,
                Number(this.numeroEdicion),
                this.nombreEdicion,
            );

            this.mensaje = 'La sala se actualizo correctamente.';
            this.editandoSala = false;

            await this.cargarSalas();

            const salaActualizada = this.salas.find((sala) => sala.id_sala === idSala);

            if (salaActualizada) {
                await this.seleccionarSala(salaActualizada);
            }
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.guardandoSala = false;
        }
    }

    async cambiarEstadoSala(sala: Sala): Promise<void> {
        this.error = '';
        this.mensaje = '';

        if (this.guardandoSala) {
            return;
        }

        this.guardandoSala = true;

        try {
            const nuevoEstado = !sala.activa;

            await this.salasService.cambiarEstadoSala(sala.id_sala, nuevoEstado);

            this.mensaje = nuevoEstado
                ? `La sala ${sala.numero} se activo correctamente.`
                : `La sala ${sala.numero} se desactivo correctamente.`;

            await this.cargarSalas();
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.guardandoSala = false;
        }
    }
}
