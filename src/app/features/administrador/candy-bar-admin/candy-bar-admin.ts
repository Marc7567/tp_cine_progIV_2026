import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CandyBarAdminService, ComboCandyBar, DatosCombo, DatosProducto, ProductoCandyBar, ProductoCombo } from '../../../core/services/services-admin/candy-bar-admin.service.js';

type SeccionCandyBar = 'productos' | 'combos';

@Component({
    selector: 'app-candy-bar-admin',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './candy-bar-admin.html',
    styleUrl: './candy-bar-admin.css'
})
export class CandyBarAdmin implements OnInit {
    private readonly servicio = inject(CandyBarAdminService);

    seccion: SeccionCandyBar = 'productos';

    productos: ProductoCandyBar[] = [];
    combos: ComboCandyBar[] = [];

    cargando = false;
    guardando = false;
    mostrarFormularioProducto = false;
    mostrarFormularioCombo = false;

    idProductoEditando: number | null = null;
    idComboEditando: number | null = null;

    error = '';
    mensaje = '';

    producto: DatosProducto = this.productoVacio();
    combo: DatosCombo = this.comboVacio();

    ngOnInit(): void {
        void this.cargarTodo();
    }

    private productoVacio(): DatosProducto {
        return {
            nombre: '',
            descripcion: '',
            categoria: 'Golosinas',
            precio: 0,
            imagen: '',
            stock: 0,
            activo: true
        };
    }

    private comboVacio(): DatosCombo {
        return {
            nombre: '',
            descripcion: '',
            precio: 0,
            cantidad_entradas: 0,
            imagen: '',
            activo: true,
            productos: []
        };
    }

    async cargarTodo(): Promise<void> {
        this.cargando = true;
        this.error = '';

        try {
            const [productos, combos] = await Promise.all([
                this.servicio.listarProductos(),
                this.servicio.listarCombos()
            ]);

            this.productos = productos;
            this.combos = combos;
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.cargando = false;
        }
    }

    cambiarSeccion(seccion: SeccionCandyBar): void {
        this.seccion = seccion;
        this.error = '';
        this.mensaje = '';
        this.cancelarFormularios();
    }

    cancelarFormularios(): void {
        this.mostrarFormularioProducto = false;
        this.mostrarFormularioCombo = false;
        this.idProductoEditando = null;
        this.idComboEditando = null;
        this.producto = this.productoVacio();
        this.combo = this.comboVacio();
    }

    nuevoProducto(): void {
        this.error = '';
        this.mensaje = '';
        this.idProductoEditando = null;
        this.producto = this.productoVacio();
        this.mostrarFormularioProducto = true;
    }

    editarProducto(producto: ProductoCandyBar): void {
        this.error = '';
        this.mensaje = '';
        this.idProductoEditando = producto.id_producto;

        this.producto = {
            nombre: producto.nombre,
            descripcion: producto.descripcion ?? '',
            categoria: producto.categoria,
            precio: Number(producto.precio),
            imagen: producto.imagen ?? '',
            stock: Number(producto.stock),
            activo: producto.activo
        };

        this.mostrarFormularioProducto = true;
    }

    async guardarProducto(): Promise<void> {
        this.error = '';
        this.mensaje = '';

        const datos: DatosProducto = {
            ...this.producto,
            nombre: this.producto.nombre.trim(),
            categoria: this.producto.categoria.trim(),
            descripcion: this.producto.descripcion?.trim() || null,
            imagen: this.producto.imagen?.trim() || null,
            precio: Number(this.producto.precio),
            stock: Number(this.producto.stock)
        };

        this.guardando = true;

        try {
            if (this.idProductoEditando !== null) {
                await this.servicio.actualizarProducto(
                    this.idProductoEditando,
                    datos
                );
                this.mensaje = 'El producto se actualizo correctamente.';
            } else {
                await this.servicio.crearProducto(datos);
                this.mensaje = 'El producto se creo correctamente.';
            }

            this.mostrarFormularioProducto = false;
            this.idProductoEditando = null;
            this.producto = this.productoVacio();
            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    async cambiarEstadoProducto(producto: ProductoCandyBar): Promise<void> {
        this.error = '';
        this.mensaje = '';

        try {
            await this.servicio.actualizarProducto(producto.id_producto, {
                nombre: producto.nombre,
                descripcion: producto.descripcion,
                categoria: producto.categoria,
                precio: Number(producto.precio),
                imagen: producto.imagen,
                stock: Number(producto.stock),
                activo: !producto.activo
            });

            this.mensaje = producto.activo
                ? 'El producto se desactivo.'
                : 'El producto se activo.';

            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        }
    }

    nuevoCombo(): void {
        this.error = '';
        this.mensaje = '';
        this.idComboEditando = null;
        this.combo = this.comboVacio();
        this.mostrarFormularioCombo = true;
    }

    editarCombo(combo: ComboCandyBar): void {
        this.error = '';
        this.mensaje = '';
        this.idComboEditando = combo.id_combo;

        this.combo = {
            nombre: combo.nombre,
            descripcion: combo.descripcion ?? '',
            precio: Number(combo.precio),
            cantidad_entradas: Number(combo.cantidad_entradas),
            imagen: combo.imagen ?? '',
            activo: combo.activo,
            productos: combo.productos.map(producto => ({ ...producto }))
        };

        this.mostrarFormularioCombo = true;
    }

    tieneProductoEnCombo(idProducto: number): boolean {
        return this.combo.productos.some(
            producto => producto.id_producto === idProducto
        );
    }

    cantidadProductoEnCombo(idProducto: number): number {
        return this.combo.productos.find(
            producto => producto.id_producto === idProducto
        )?.cantidad ?? 1;
    }

    cambiarProductoCombo(idProducto: number, seleccionado: boolean): void {
        if (seleccionado) {
            if (!this.tieneProductoEnCombo(idProducto)) {
                this.combo.productos = [
                    ...this.combo.productos,
                    { id_producto: idProducto, cantidad: 1 }
                ];
            }
        } else {
            this.combo.productos = this.combo.productos.filter(
                producto => producto.id_producto !== idProducto
            );
        }
    }

    cambiarCantidadCombo(idProducto: number, cantidad: number | string): void {
        const cantidadNumero = Number(cantidad);

        this.combo.productos = this.combo.productos.map(
            (producto: ProductoCombo) =>
                producto.id_producto === idProducto
                    ? { ...producto, cantidad: cantidadNumero }
                    : producto
        );
    }

    nombreProducto(idProducto: number): string {
        return this.productos.find(
            producto => producto.id_producto === idProducto
        )?.nombre ?? `Producto #${idProducto}`;
    }

    async guardarCombo(): Promise<void> {
        this.error = '';
        this.mensaje = '';

        const datos: DatosCombo = {
            ...this.combo,
            nombre: this.combo.nombre.trim(),
            descripcion: this.combo.descripcion?.trim() || null,
            imagen: this.combo.imagen?.trim() || null,
            precio: Number(this.combo.precio),
            cantidad_entradas: Number(this.combo.cantidad_entradas),
            productos: this.combo.productos.map(producto => ({
                id_producto: Number(producto.id_producto),
                cantidad: Number(producto.cantidad)
            }))
        };

        this.guardando = true;

        try {
            if (this.idComboEditando !== null) {
                await this.servicio.actualizarCombo(this.idComboEditando, datos);
                this.mensaje = 'El combo se actualizo correctamente.';
            } else {
                await this.servicio.crearCombo(datos);
                this.mensaje = 'El combo se creo correctamente.';
            }

            this.mostrarFormularioCombo = false;
            this.idComboEditando = null;
            this.combo = this.comboVacio();
            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    async cambiarEstadoCombo(combo: ComboCandyBar): Promise<void> {
        this.error = '';
        this.mensaje = '';

        try {
            await this.servicio.cambiarEstadoCombo(combo.id_combo, !combo.activo);
            this.mensaje = combo.activo
                ? 'El combo se desactivo.'
                : 'El combo se activo.';

            await this.cargarTodo();
        } catch (error: unknown) {
            this.error = this.mensajeError(error);
        }
    }

    private mensajeError(error: unknown): string {
        return error instanceof Error
            ? error.message
            : 'Ocurrio un error inesperado.';
    }
}
